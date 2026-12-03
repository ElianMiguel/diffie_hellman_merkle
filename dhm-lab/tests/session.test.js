import test from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {presets} from '../src/presets.js'
import {exchange, configureSession, establish, createSession, publicSnapshot, exportPublicSession, sendMessage, receiveMessage, observe, closeSession} from '../src/dhm.js'
import {encodeSecret, importHkdf, hkdfParams, makeTranscript, deriveDirectionalKeys, encryptPacket, decryptPacket, hex, nonceBytes, newSessionIdentity, bindTranscript} from '../src/crypto.js'

test('fixtures de demonstração e todos os pares didáticos', () => {
  for (const [id,a,b,A,B,S] of [
    ['D1',6n,15n,8n,19n,2n], ['X',314159n,271828n,4204301n,10502970n,7522834n],
    ['X-fraco',7n,11n,1862497n,1103175n,5519463n]
  ]) {
    const x = exchange(presets[id], {a,b})
    assert.deepEqual([x.A,x.B,x.alice.secret,x.bob.secret], [A,B,S,S])
  }
  for (const group of [presets.D1,presets.D2a,presets.D2b]) {
    for (let a=1n; a<group.n; a++) for (let b=1n; b<group.n; b++) {
      const {alice,bob,degenerate} = exchange(group, {a,b})
      const expected = group.g ** (a*b) % group.p
      assert.equal(alice.secret, expected)
      assert.equal(bob.secret, expected)
      assert.equal(degenerate, expected === 1n)
    }
  }
  assert.ok(exchange(presets['X-fraco'], {a:4n,b:8n}).degenerate)
  assert.throws(() => exchange(presets.D1, {a:0n}))
})

test('HKDF RFC 5869 A.1, 42 bytes', async () => {
  const material = await importHkdf(new Uint8Array(22).fill(11), 'deriveBits', webcrypto)
  const algorithm = hkdfParams(Buffer.from('000102030405060708090a0b0c','hex'), Buffer.from('f0f1f2f3f4f5f6f7f8f9','hex'))
  const bits = await webcrypto.subtle.deriveBits(algorithm, material, 336)
  assert.equal(hex(new Uint8Array(bits)), '3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865')
  assert.equal(hex(encodeSecret(1n, presets.X.p)), '00000001')
  assert.throws(() => nonceBytes(1n << 96n))
})

test('transcrição v1, direitos das chaves e rejeições reais de AES-GCM', async () => {
  const identity = newSessionIdentity()
  const r = bindTranscript(identity,{p:23n,g:5n,n:22n,A:8n,B:19n})
  assert.equal(makeTranscript(r), JSON.stringify(['DHM-LAB/v1',r.id,'23','5','22','8','19',r.saltHex]))
  const a = await deriveDirectionalKeys(2n,r,'A'), b = await deriveDirectionalKeys(2n,r,'B')
  assert.notEqual(a['A>B'], b['A>B'])
  assert.deepEqual(a['A>B'].usages, ['encrypt'])
  assert.equal(a['A>B'].extractable, false)
  await assert.rejects(crypto.subtle.exportKey('raw',b['A>B']))
  const packet = await encryptPacket(r,a,'A>B','Olá 🧪')
  assert.equal(await decryptPacket(r,b,packet), 'Olá 🧪')
  const flip = s => (s[0] === '0' ? '1' : '0') + s.slice(1)
  const encoded = packet.ciphertextTagHex
  for (const patch of [{ciphertextTagHex:flip(encoded)},
    {ciphertextTagHex:encoded.slice(0,-32) + flip(encoded.slice(-32))},
    {nonceHex:'ff'.repeat(12)}, {seqDec:'01'}, {direction:'A>A'}, {sessionId:'xx'},
    {ciphertextTagHex:'A1'}, {seqDec:'1', nonceHex:hex(nonceBytes(1n))}]) {
    await assert.rejects(decryptPacket(r,b,{...packet,...patch}))
  }
  await assert.rejects(decryptPacket({...r,B:3n},b,packet))
  await assert.rejects(decryptPacket(r,await deriveDirectionalKeys(3n,r,'B'),packet))
  await assert.rejects(encryptPacket(r,b,'A>B','papel incorreto'))
  const rebound = bindTranscript(identity,r)
  const rederived = await deriveDirectionalKeys(2n,rebound,'A')
  assert.equal((await encryptPacket(rebound,rederived,'A>B','nova derivação')).seqDec, '1')
  await assert.rejects(encryptPacket({...r},a,'A>B','registro copiado'))
})

test('sessões independentes, perspectivas e lista pública permitida', async () => {
  const session = configureSession(presets.D1, {a:6n,b:15n})
  assert.equal(session.status, 'configured')
  await assert.rejects(sendMessage(session,'A>B','cedo'))
  const started = establish(session)
  assert.equal(session.status, 'exchanged')
  await assert.rejects(establish(session))
  await started
  const other = await createSession(presets.X)
  const msg = '∑ mensagem privada 🧪'
  for (const dir of ['A>B','B>A']) {
    const {packet, received} = await sendMessage(session,dir,msg)
    assert.equal(received, msg)
    assert.equal(packet.seqDec, '0')
    await assert.rejects(receiveMessage(other, packet))
    await assert.rejects(receiveMessage(session, packet))
  }
  const snapshot = publicSnapshot(session)
  assert.notEqual(snapshot.saltHex, publicSnapshot(other).saltHex)
  assert.notEqual(session.id, other.id)
  assert.deepEqual(Object.keys(snapshot).sort(), ['version','id','groupId','p','g','n','A','B','saltHex','policy','status','packets'].sort())
  for (const packet of snapshot.packets) assert.deepEqual(Object.keys(packet).sort(),
    ['sessionId','direction','seqDec','nonceHex','ciphertextTagHex'].sort())
  assert.deepEqual(snapshot.policy, {initiator:{min:1n,max:21n}, responder:{min:1n,max:21n}})
  const output = exportPublicSession(session)
  assert.ok(!output.includes(msg))
  assert.equal(JSON.parse(output).p,'23')
  snapshot.packets[0].nonceHex = ''
  assert.notEqual(publicSnapshot(session).packets[0].nonceHex,'')
  assert.equal(observe(session,'A').messages.length,2)
  assert.equal(observe(session,'B').messages[1].text,msg)
  closeSession(session)
  await assert.rejects(sendMessage(session,'B>A',msg))
  assert.throws(() => observe(session,'A'))
  assert.equal(publicSnapshot(session).status,'closed')
  assert.equal(other.status,'ready')
})

test('falha em encrypt consome sequência, concorrência e limite de mensagens', async () => {
  let first = true
  const subtle = new Proxy(webcrypto.subtle, {get(target, name) {
    if (name === 'encrypt' && first) {
      first = false
      return async () => { throw new Error('falha injetada') }
    }
    return target[name].bind(target)
  }})
  const s = await createSession(presets.D1,{api:{getRandomValues:b => webcrypto.getRandomValues(b),subtle}})
  await assert.rejects(sendMessage(s,'A>B','x'), /injetada/)
  await assert.rejects(sendMessage(s,'A>B','é'.repeat(2049)))
  const results = await Promise.allSettled(Array.from({length:21}, () => sendMessage(s,'A>B','x')))
  const seqs = results.filter(r => r.status === 'fulfilled').map(r => r.value.packet.seqDec)
  assert.deepEqual(seqs, Array.from({length:20}, (_,i) => String(i+1)))
  assert.equal(results[20].status,'rejected')
})

test('encerramento durante a derivação e falha da API', async () => {
  const s = configureSession(presets.D1)
  const work = establish(s)
  closeSession(s)
  await assert.rejects(work)
  assert.equal(s.status,'closed')
  const broken = configureSession(presets.D1, {api:{getRandomValues:b => crypto.getRandomValues(b)}})
  await assert.rejects(establish(broken))
  assert.equal(broken.status,'error')
})

test('troca com expoentes aleatórios e comunicação em ffdhe2048', async () => {
  const s = await createSession(presets.R)
  assert.equal((await sendMessage(s,'B>A','Referência')).received, 'Referência')
})

test('DHM aleatório completo em R antes de HKDF', () => {
  const x = exchange(presets.R)
  assert.equal(x.alice.secret, x.bob.secret)
  assert.notEqual(x.alice.secret, 1n)
})

test('pacotes v1 contra fixtures independentes nas duas direções', async () => {
  // Identidade e salt fixos exclusivamente para este vetor isolado.
  const identity = newSessionIdentity({getRandomValues:b => b.fill(b.length === 16 ? 1 : 0xba)})
  const r = bindTranscript(identity,{p:23n,g:5n,n:22n,A:8n,B:19n})
  for (const [role,direction,expected] of [
    ['A','A>B','1b864ac756562e0c511f48a71e061fc535153cfedd9d479618'],
    ['B','B>A','f7d9fc215912495d24c785996e1a455c7dc95b25bdba27f78d']
  ]) {
    const keys = await deriveDirectionalKeys(2n,r,role)
    const packet = await encryptPacket(r,keys,direction,'Olá 🧪')
    assert.equal(packet.ciphertextTagHex,expected)
  }
})

test('a transcrição distingue valores públicos e deixa a identidade civil indeterminada', async () => {
  const s = await createSession(presets.D1)
  const r = publicSnapshot(s)
  assert.equal(makeTranscript({...r,claimedPeer:'Bob'}), makeTranscript({...r,claimedPeer:'Outro participante'}))
  assert.notEqual(makeTranscript(r),makeTranscript({...r,B:r.B+1n}))
  assert.equal(Object.hasOwn(observe(s,'A'),'authenticatedPeer'),false)
  closeSession(s)
})

test('convenção v2 em R, vetor independente, ida e volta e autenticação',async()=>{
  const {createHash,hkdfSync,createCipheriv}=await import('node:crypto')
  const s=await createSession(presets.R)
  const r=publicSnapshot(s)
  assert.equal(r.version,2)
  const view=observe(s,'A')
  assert.equal(view.keys[0].id,s.id+'/A>B')
  const T=JSON.stringify(['DHM-LAB/v2',r.id,...[r.p,r.g,r.n,r.A,r.B].map(String),r.saltHex])
  const digest=createHash('sha256').update(T).digest('hex')
  const material=Buffer.from(view.secret.toString(16).padStart(512,'0'),'hex')
  for(const direction of ['A>B','B>A']){
    const info=Buffer.from(JSON.stringify(['DHM-LAB/key/v2',digest,direction]))
    const key=hkdfSync('sha256',material,Buffer.from(r.saltHex,'hex'),info,16)
    const cipher=createCipheriv('aes-128-gcm',key,Buffer.alloc(12))
    cipher.setAAD(Buffer.from(JSON.stringify(['DHM-LAB/msg/v2',T,direction,'0'])))
    const expected=Buffer.concat([cipher.update('Olá R','utf8'),cipher.final(),cipher.getAuthTag()]).toString('hex')
    const {packet,received}=await sendMessage(s,direction,'Olá R')
    assert.equal(packet.ciphertextTagHex,expected)
    assert.equal(received,'Olá R')
    const receiver=await deriveDirectionalKeys(view.secret,r,direction==='A>B'?'B':'A')
    const altered=(expected[0]==='0'?'1':'0')+expected.slice(1)
    await assert.rejects(decryptPacket(r,receiver,{...packet,ciphertextTagHex:altered}))
  }
})
