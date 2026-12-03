import {validateGroup, validatePublic, powMod, sampleExponent, requireValue, exponentRange} from './math.js'
import {presets} from './presets.js'
import {deriveDirectionalKeys, directions, encryptPacket, decryptPacket, validatePacket, newSessionIdentity, bindTranscript} from './crypto.js'

/** Seleção explícita pelo observador. ID, salt e chaves continuam novos. */
export const demoExponents = Object.freeze({
  D1:Object.freeze({a:6n, b:15n}),
  X:Object.freeze({a:314159n, b:271828n}),
  'X-fraco':Object.freeze({a:7n, b:11n})
})

function participant(group, policy, exponent, rng) {
  const x = exponent === undefined ? sampleExponent(group.n, policy, rng) : exponent
  requireValue(typeof x === 'bigint' && x >= policy.min && x <= policy.max, 'Expoente fora da política')
  return {exponent:x, publicValue:powMod(group.g, x, group.p), messages:[]}
}

export function exchange(input, {a, b, policyA, policyB, rng} = {}) {
  const group = validateGroup(input)
  const policy = Object.freeze({initiator:exponentRange(group.n, policyA), responder:exponentRange(group.n, policyB)})
  const alice = participant(group, policy.initiator, a, rng)
  const bob = participant(group, policy.responder, b, rng)
  const A = validatePublic(alice.publicValue, group)
  const B = validatePublic(bob.publicValue, group)
  alice.secret = powMod(B, alice.exponent, group.p)
  bob.secret = powMod(A, bob.exponent, group.p)
  requireValue(alice.secret === bob.secret, 'Segredos divergentes')
  return {alice, bob, group, policy, A, B, degenerate:alice.secret === 1n}
}

const sessions = new WeakMap()

function state(session) {
  const data = sessions.get(session)
  requireValue(data, 'Sessão desconhecida')
  return data
}

function ready(data) {
  requireValue(data.status === 'ready', 'Sessão indisponível')
}

/** A interface recebe um identificador opaco. A criação pode ser acompanhada em etapas. */
export function configureSession(input = presets.X, {api = crypto, a, b, policyA, policyB, rng} = {}) {
  const group = validateGroup(input)
  const identity = newSessionIdentity(api)
  const {id} = identity
  const handle = Object.freeze({id, get status() { return state(this).status }})
  sessions.set(handle, {api, group, status:'configured', options:{a,b,policyA:exponentRange(group.n,policyA),
    policyB:exponentRange(group.n,policyB),rng:rng ?? (bytes => api.getRandomValues(bytes))},
    identity, reserved:0, packets:[], received:new Set()})
  return handle
}

export async function establish(session) {
  const data = state(session)
  requireValue(data.status === 'configured', 'Troca já iniciada')
  try {
    const {group, api, identity} = data
    const {A, B, policy, alice, bob} = exchange(group, data.options)
    data.options = null
    data.record = bindTranscript(identity,{...group,A,B,version:2})
    data.policy = policy
    data.status = 'exchanged'
    const [ak, bk] = await Promise.all([
      deriveDirectionalKeys(alice.secret, data.record, 'A', api),
      deriveDirectionalKeys(bob.secret, data.record, 'B', api)
    ])
    requireValue(data.status === 'exchanged', 'Sessão encerrada durante a troca')
    data.alice = {...alice, keys:ak}
    data.bob = {...bob, keys:bk}
    data.status = 'ready'
    return session
  } catch (error) {
    if (data.status !== 'closed') data.status = 'error'
    throw error
  }
}

export async function createSession(group, options) {
  return establish(configureSession(group, options))
}

export function publicSnapshot(session) {
  const {record, group, policy, packets, status} = state(session)
  requireValue(record, 'Transcrição indisponível')
  const {id, p, g, n, A, B, saltHex} = record
  return structuredClone({version:record.version, id, groupId:group.id, p, g, n, A, B, saltHex, policy,
    status, packets:packets.map(packet => validatePacket(record, packet))})
}

export function exportPublicSession(session) {
  return JSON.stringify(publicSnapshot(session), (_, v) => typeof v === 'bigint' ? v.toString() : v)
}

export function observe(session, role) {
  const data = state(session)
  ready(data)
  requireValue(role === 'A' || role === 'B', 'Papel inválido')
  const actor = role === 'A' ? data.alice : data.bob
  return structuredClone({exponent:actor.exponent, secret:actor.secret, degenerate:actor.secret === 1n,
    messages:actor.messages, keys:directions.map(direction => ({
      direction, id:session.id + '/' + direction, derived:!!actor.keys[direction]}))})
}

function reserve(data) {
  ready(data)
  requireValue(data.reserved < 20, 'Limite de 20 mensagens')
  data.reserved++
}

// A reserva também bloqueia duas entregas concorrentes da mesma sequência.
async function deliver(data, packet) {
  const copy = validatePacket(data.record, packet)
  const token = copy.direction + '/' + copy.seqDec
  requireValue(!data.received.has(token), 'Sequência duplicada')
  data.received.add(token)
  try {
    const recipient = copy.direction === 'A>B' ? data.bob : data.alice
    const text = await decryptPacket(data.record, recipient.keys, copy, data.api)
    ready(data)
    recipient.messages.push({direction:copy.direction, seqDec:copy.seqDec, text})
    data.packets.push(copy)
    return text
  } catch (error) {
    data.received.delete(token)
    throw error
  }
}

export async function receiveMessage(session, packet) {
  const data = state(session)
  reserve(data)
  try { return await deliver(data, packet) }
  catch (error) { data.reserved--; throw error }
}

export async function sendMessage(session, direction, text) {
  const data = state(session)
  reserve(data)
  try {
    const sender = direction === 'A>B' ? data.alice : data.bob
    const packet = await encryptPacket(data.record, sender.keys, direction, text, data.api)
    ready(data)
    const received = await deliver(data, packet)
    sender.messages.push({direction, seqDec:packet.seqDec, text})
    return {packet, received}
  } catch (error) { data.reserved--; throw error }
}

export function closeSession(session) {
  const data = state(session)
  data.status = 'closed'
  data.options = data.alice = data.bob = null
}
