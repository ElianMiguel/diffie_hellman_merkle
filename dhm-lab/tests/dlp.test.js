import test from 'node:test'
import assert from 'node:assert/strict'
import {presets} from '../src/presets.js'
import {powMod} from '../src/math.js'
import {exhaustive,prepareBsgs,solveBsgs} from '../src/attacks.js'

test('cada representante, inclusive identidade e último, com custos exatos', () => {
  for (const group of [presets.D1,presets.D2a,presets.D2b,presets['X-fraco']]) {
    const prep = prepareBsgs(group,{traceLimit:200})
    assert.equal(prep.status,'completed')
    const {m} = prep.prepared
    assert.deepEqual([prep.metrics.mul,prep.metrics.inverse,prep.metrics.insert,prep.metrics.peakEntries], [m,1n,m,m])
    for (let x=0n; x<group.n; x++) {
      const y = powMod(group.g,x,group.p)
      const a = exhaustive(group,y)
      const b = solveBsgs(prep.prepared,y,{traceLimit:2})
      assert.deepEqual([a.x,a.recoveredValid,a.metrics.mul,a.metrics.compare],[x,true,x,x+1n])
      assert.deepEqual([b.x,b.recoveredValid,b.metrics.mul,b.metrics.lookup,b.metrics.compare],[x,true,x/m,x/m+1n,0n])
      assert.equal(b.trace.length, Math.min(2,Number(x/m+1n)))
      assert.equal(b.metrics.traceTruncated,x/m >= 2n)
    }
  }
})

test('política restrita e limites com distinção de execução parcial', () => {
  const g = presets.D1
  const r = exhaustive(g,8n,{maxExponent:6n})
  assert.deepEqual([r.x,r.metrics.mul,r.metrics.compare],[6n,6n,6n])
  assert.equal(exhaustive(g,8n,{maxExponent:5n}).status,'invalid')
  assert.equal(exhaustive(g,8n,{maxMul:3n}).metrics.mul,3n)
  assert.equal(exhaustive(g,8n,{timeoutMs:0}).status,'limit')
  assert.equal(exhaustive(presets['E1-24'],1n).metrics,null)
  assert.equal(prepareBsgs(presets.X,{maxEntries:724n}).metrics,null)
  for (const fn of [g => exhaustive(g,1n),prepareBsgs]) assert.equal(fn(presets.R).status,'not_run')
})

test('cancelamento no meio das fases, sem cache parcial e sem solução falsa', () => {
  for (const fn of [o => prepareBsgs(presets.D1,o),o => exhaustive(presets.D1,8n,o),
    o => solveBsgs(prepareBsgs(presets.D1).prepared,19n,o)]) {
    let polls = 0
    const result = fn({shouldCancel:() => ++polls === 3})
    assert.equal(result.status,'cancelled')
    assert.equal(result.metrics.mul,2n)
    assert.equal(result.prepared,undefined)
    assert.equal(result.x,undefined)
  }
})

test('alvos inválidos, tabela incompatível e projeção de parâmetros', () => {
  const pre = prepareBsgs(presets.D2b).prepared
  assert.equal(solveBsgs(pre,2n).status,'invalid')
  assert.equal(solveBsgs(pre,3n,{group:presets.D2a}).metrics,null)
  assert.equal(solveBsgs({...pre},3n).status,'invalid')
  assert.equal(exhaustive({...presets.D1,a:6n},8n).status,'invalid')
  assert.ok(Object.isFrozen(pre))
  const d1 = prepareBsgs(presets.D1,{traceLimit:2})
  assert.equal(d1.trace.length,2)
  assert.equal(d1.metrics.traceTruncated,true)
  const hit = solveBsgs(d1.prepared,8n,{traceLimit:4}).trace.at(-1)
  assert.deepEqual([hit.i,hit.j],[1n,1n])
})

test('cache demonstrativo de um grupo e contrato clonável de tarefa pública', async () => {
  const {createBsgsCache,makeDlpJob} = await import('../src/attacks.js')
  const cache = createBsgsCache()
  const first = cache.prepare(presets.D1)
  assert.equal(cache.prepare(presets.D1).prepared,first.prepared)
  assert.equal(cache.prepare(presets.X,{shouldCancel:() => true}).prepared,undefined)
  assert.notEqual(cache.prepare(presets.D1).prepared,first.prepared)
  cache.clear()
  assert.equal(cache.prepare(presets.D1).reused,false)
  const job = makeDlpJob(1,presets.D1,8n,'exhaustive',{maxExponent:8n,seed:'privada',a:6n})
  assert.deepEqual(structuredClone(job),{version:1,jobId:1,type:'solveDlp',
    payload:{group:{p:23n,g:5n,n:22n},target:8n,algorithm:'exhaustive',maxExponent:8n}})
  assert.throws(() => makeDlpJob(1,{...presets.D1,keys:{}},8n,'bsgs'))
})
