import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mod, invMod, powMod, ceilSqrt, isPrime, factorSmall, validateGroup, validatePublic, parseCustom, sampleExponent, subgroupCycle} from '../src/math.js'
import {E1, presets} from '../src/presets.js'

test('aritmética e erros de domínio', () => {
  assert.equal(mod(-13n, 5n), 2n)
  assert.equal(invMod(-3n, 11n), 7n)
  assert.throws(() => invMod(6n, 12n))
  assert.throws(() => mod(1n, 0n))
  assert.throws(() => powMod(2n, -1n, 13n))
  for (let root of [0n, 1n, 12n, 1n << 400n]) {
    assert.equal(ceilSqrt(root * root), root)
    assert.equal(ceilSqrt(root * root + 1n), root + 1n)
    if (root > 1n) assert.equal(ceilSqrt(root * root - 1n), root)
  }
  assert.throws(() => ceilSqrt(-1n))
})

test('expoentes 0..63, fórmula binária, referência direta e traço', () => {
  for (let e = 0n; e <= 63n; e++) {
    const result = powMod(-3n, e, 23n, {traceLimit: 200})
    const bits = e.toString(2).slice(1)
    assert.equal(result.square, BigInt(bits.length))
    assert.equal(result.mul, BigInt(bits.length + bits.replaceAll('0', '').length))
    assert.equal(result.mul, BigInt(result.trace.length))
    assert.equal(result.value, mod((-3n) ** e, 23n))
    assert.equal(result.value, powMod(-3n, e, 23n))
  }
  const clipped = powMod(2n, 1n << 400n, 13n, {traceLimit: 200})
  assert.equal(clipped.trace.length, 200)
  assert.equal(clipped.traceTruncated, true)
})

test('primalidade, ordem e fatores dos presets', () => {
  for (const preset of Object.values(presets)) {
    const group = validateGroup(preset)
    assert.equal(group.n, preset.n)
    assert.equal(group.factors.reduce((a,b) => a*b, 1n), group.n)
    assert.equal(powMod(group.g, group.n, group.p), 1n)
    for (const r of new Set(group.factors)) {
      if (group !== validateGroup(presets.R)) assert.ok(isPrime(r))
      assert.notEqual(powMod(group.g, group.n / r, group.p), 1n)
    }
  }
  assert.deepEqual(E1.map(g => g.p.toString(2).length), [12,16,20,24,28,32,36,40])
  assert.deepEqual(factorSmall(144n), [2n,2n,2n,2n,3n,3n])
  assert.deepEqual(factorSmall(1n), [])
  assert.equal(isPrime(561n), false)
  assert.throws(() => factorSmall(1n << 40n))
})

test('literal ffdhe2048 contra digest da fórmula independente da RFC', () => {
  assert.equal(presets.R.p.toString(2).length, 2048)
  assert.equal(presets.R.n.toString(2).length, 2047)
  assert.equal(createHash('sha256').update(Buffer.from(presets.R.p.toString(16), 'hex')).digest('hex'), '9cd3b7f336872f46c09428d1bbc19877a4d440512cda8d1c1cf0cd6e33698966')
})

test('validação de grupo personalizado, alvo e sintaxe', () => {
  assert.equal(validateGroup({p: 31n, g: 2n}).n, 5n)
  for (const [p,g,n] of [[9n,2n],[13n,0n],[13n,1n],[13n,13n],[13n,3n,12n],[presets.R.p,3n]]) {
    assert.throws(() => validateGroup({p,g,n}))
  }
  for (const y of [0n,1n,2n,13n]) assert.throws(() => validatePublic(y, presets.D2b))
  assert.equal(validatePublic(1n, presets.D2b, {allowIdentity:true}), 1n)
  for (const s of ['01','+1','-1','1.3','2e3','9'.repeat(14),'1099511627776']) assert.throws(() => parseCustom(s))
  assert.equal(parseCustom('123'), 123n)
})

test('amostragem por rejeição e máscara dos bits excedentes', () => {
  const draws = [255, 4]
  assert.equal(sampleExponent(7n, {min:2n,max:6n}, b => b.fill(draws.shift())), 6n)
  assert.equal(draws.length, 0)
  assert.throws(() => sampleExponent(3n, {min:0n}))
})

test('ciclo do subgrupo e prefixos limitados', () => {
  assert.deepEqual(subgroupCycle(presets.D2b), {elements:[1n,3n,9n],next:1n,complete:true,order:3n})
  const x = subgroupCycle(presets.X)
  assert.equal(x.elements.length,100)
  assert.equal(x.complete,false)
  assert.throws(() => subgroupCycle(presets.X,101))
})
