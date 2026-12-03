import {requireValue} from './math.js'

export const directions = Object.freeze(['A>B', 'B>A'])
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true})
const counterLimit = 1n << 96n
const allocations = new WeakMap()
const channels = new WeakMap()
const senders = new WeakMap()
export const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')

/** Apenas identidades novas recebem um alocador de nonces. */
export function newSessionIdentity(api = crypto) {
  const identity = Object.freeze({id:hex(api.getRandomValues(new Uint8Array(16))),
    saltHex:hex(api.getRandomValues(new Uint8Array(32)))})
  allocations.set(identity, {'A>B':0n, 'B>A':0n})
  return identity
}

export function bindTranscript(identity, {p,g,n,A,B,version=1}) {
  const allocation = allocations.get(identity)
  requireValue(allocation, 'Identidade de sessão desconhecida')
  requireValue(version === 1 || version === 2, 'Versão de protocolo inválida')
  const record = Object.freeze({...identity, p,g,n,A,B,version})
  channels.set(record,allocation)
  return record
}

function bytesOf(hexString) {
  return Uint8Array.from(hexString.match(/../g) ?? [], s => parseInt(s, 16))
}

function fixedBytes(value, size) {
  requireValue(typeof value === 'bigint' && value >= 0n && value < (1n << BigInt(size * 8)), 'Inteiro fora da largura')
  return bytesOf(value.toString(16).padStart(size * 2, '0'))
}

export function encodeSecret(s, p) {
  requireValue(typeof p === 'bigint' && s >= 1n && s < p, 'Segredo fora do corpo')
  return fixedBytes(s, Math.ceil(p.toString(2).length / 8))
}

export function makeTranscript({id, p, g, n, A, B, saltHex, version=1}) {
  requireValue(typeof id === 'string' && /^[a-f0-9]{32}$/.test(id) &&
    typeof saltHex === 'string' && /^[a-f0-9]{64}$/.test(saltHex), 'ID ou salt inválido')
  const numbers = [p, g, n, A, B].map(value => {
    requireValue(typeof value === 'bigint' && value > 0n, 'Transcrição inválida')
    return value.toString()
  })
  return JSON.stringify(['DHM-LAB/v'+version, id, ...numbers, saltHex])
}

export async function importHkdf(ikm, usage, api = crypto) {
  return api.subtle.importKey('raw', ikm, 'HKDF', false, [usage])
}

export function hkdfParams(salt, info) {
  return {name:'HKDF', hash:'SHA-256', salt, info}
}

/** Cada chamada pertence a um único participante. As chaves ficam no controlador. */
export async function deriveDirectionalKeys(secret, record, role, api = crypto) {
  requireValue(role === 'A' || role === 'B', 'Papel inválido')
  const transcript = makeTranscript(record)
  const material = await importHkdf(encodeSecret(secret, record.p), 'deriveKey', api)
  const version = record.version ?? 1
  const context = version === 2
    ? hex(new Uint8Array(await api.subtle.digest('SHA-256',encoder.encode(transcript))))
    : transcript
  const entries = await Promise.all(directions.map(async direction => {
    const info = encoder.encode(JSON.stringify(['DHM-LAB/key/v'+version, context, direction]))
    const usage = direction[0] === role ? 'encrypt' : 'decrypt'
    const key = await api.subtle.deriveKey(hkdfParams(bytesOf(record.saltHex), info), material,
      {name:'AES-GCM', length:128}, false, [usage])
    if (usage === 'encrypt' && channels.has(record)) {
      senders.set(key, {record, direction, allocation:channels.get(record)})
    }
    return [direction, key]
  }))
  return Object.freeze(Object.fromEntries(entries))
}

function gcm(record, direction, seqDec, iv) {
  const aad = ['DHM-LAB/msg/v'+(record.version ?? 1), makeTranscript(record), direction, seqDec]
  return {name:'AES-GCM', iv, additionalData:encoder.encode(JSON.stringify(aad)), tagLength:128}
}

export function nonceBytes(seq) {
  return fixedBytes(seq, 12)
}

/** Reserva síncrona por identidade de sessão e direção, inclusive após nova derivação. Uma rejeição de encrypt consome o contador. */
export async function encryptPacket(record, keys, direction, text, api = crypto) {
  requireValue(directions.includes(direction) && typeof text === 'string' && text.length <= 4096, 'Direção ou mensagem inválida')
  const bytes = encoder.encode(text)
  requireValue(bytes.length <= 4096, 'Mensagem acima de 4 KiB')
  const key = keys[direction]
  const sender = senders.get(key)
  requireValue(sender?.record === record && sender.direction === direction, 'Chave de envio incompatível')
  const seq = sender.allocation[direction]
  requireValue(seq < counterLimit, 'Contador esgotado')
  const iv = nonceBytes(seq)
  const seqDec = seq.toString()
  sender.allocation[direction] = seq + 1n
  const buffer = await api.subtle.encrypt(gcm(record, direction, seqDec, iv), key, bytes)
  return Object.freeze({sessionId:record.id, direction, seqDec, nonceHex:hex(iv), ciphertextTagHex:hex(new Uint8Array(buffer))})
}

export function validatePacket(record, packet) {
  const {sessionId, direction, seqDec, nonceHex, ciphertextTagHex} = packet
  const keys = ['sessionId','direction','seqDec','nonceHex','ciphertextTagHex']
  requireValue(Object.keys(packet).length === keys.length && keys.every(k => Object.hasOwn(packet,k)) &&
    sessionId === record.id && directions.includes(direction), 'Pacote incompatível')
  requireValue(typeof seqDec === 'string' && seqDec.length <= 29 && /^(0|[1-9][0-9]*)$/.test(seqDec), 'Sequência inválida')
  requireValue(nonceHex === hex(nonceBytes(BigInt(seqDec))), 'Nonce incoerente')
  requireValue(typeof ciphertextTagHex === 'string' && ciphertextTagHex.length >= 32 &&
    ciphertextTagHex.length <= 8224 && ciphertextTagHex.length % 2 === 0 && /^[a-f0-9]+$/.test(ciphertextTagHex), 'Cifra ou tag inválida')
  return {sessionId, direction, seqDec, nonceHex, ciphertextTagHex}
}

export async function decryptPacket(record, keys, packet, api = crypto) {
  const {direction, seqDec, nonceHex, ciphertextTagHex} = validatePacket(record, packet)
  const result = await api.subtle.decrypt(gcm(record, direction, seqDec, bytesOf(nonceHex)), keys[direction], bytesOf(ciphertextTagHex))
  return decoder.decode(result)
}
