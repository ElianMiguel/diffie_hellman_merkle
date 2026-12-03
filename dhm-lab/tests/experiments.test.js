import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {presets} from '../src/presets.js'
import {fixtureCases, eligibility, runExperiment, summarize, amortization} from '../src/experiments.js'
import {exportJSON, importJSON, exportCSV, importCSV} from '../src/results.js'

test('listas congeladas e reprodutíveis por SHA-256 e rejeição', () => {
  const bytes = readFileSync(new URL('../fixtures/scientific-v1.json',import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'1878277c1fc7b50a93c698a42fcff3470099e4a90984812c90dadd22d93f9227')
  for (const [study,total] of [['E1',96],['E2',60],['E3',60],['E4',30]]) {
    const cases = fixtureCases(study)
    assert.equal(cases.length,total)
    for (const c of cases) for (const role of ['a','b']) {
      const last = role === 'a' && c.policy === 'restricted' ? 255n : c.group.n-1n
      const mask = (1n << BigInt((last-1n).toString(2).length))-1n
      let k = 0, v
      do {
        const text = ['DHM-LAB/fixtures/v1',c.caseId,role,k++].join('/')
        v = BigInt('0x'+createHash('sha256').update(text).digest('hex')) & mask
      } while (v >= last)
      assert.equal(c[role],v+1n)
    }
  }
  assert.throws(() => fixtureCases('E4',['X','X']))
  assert.throws(() => fixtureCases('E1',['E1-12'],13))
})

test('matriz E1 e dados ausentes em 36/40 bits', async () => {
  assert.ok(eligibility('E1',presets['E1-24'],'exhaustive'))
  assert.equal(eligibility('E1',presets['E1-36'],'bsgs',true),null)
  const {manifest:m} = await runExperiment('E1',{groups:['E1-36','E1-40'],count:1,repetitions:1})
  assert.equal(m.rows.length,14)
  for (const row of m.rows) {
    if (row.algorithm === 'dhm') assert.equal(row.status,'completed')
    else {
      assert.equal(row.status,'not_run')
      assert.equal(row.metrics,null)
      assert.ok(row.reason)
    }
  }
  assert.deepEqual(importCSV(exportCSV(m)).manifest,m)
})

test('E4, caches frios por estratégia e repetição, identidade em prefixos', async () => {
  const {manifest:m,history} = await runExperiment('E4',{count:5})
  assert.equal(new Set(history.map(h => h.saltHex)).size,5)
  assert.equal(m.rows.length,3*(3*5+1))
  for (let rep=1; rep<=3; rep++) {
    const prefix = amortization(m.rows,rep)
    assert.deepEqual(prefix.map(v => v.n),[1,5])
    assert.deepEqual(prefix.map(v => v.saved),[0n,2900n])
    const group = m.rows.filter(r => r.repetition === rep)
    assert.equal(group[0].strategy,rep % 2 ? 'independent' : 'reused')
    assert.equal(group.filter(r => r.strategy === 'reused' && r.phase === 'prepare').length,1)
    assert.deepEqual(group.filter(r => r.phase === 'query' && r.strategy === 'reused').map(r => r.sessionId),history.map(h => h.id))
  }
  const aggregated = summarize(m.rows).find(r => r.series.endsWith('reused/query'))
  assert.equal(aggregated.instances.length,5)
  assert.ok(aggregated.instances.every(i => i.repetitions === 3))
  const changed = structuredClone(m.rows)
  changed.find(r => r.phase === 'query').target++
  assert.throws(() => amortization(changed,1))
})

test('cancelamento preserva linhas verificadas e sinaliza pendências', async () => {
  let cancel = false
  const {manifest:m} = await runExperiment('E1',{count:1,groups:['E1-12'],shouldCancel:() => cancel,
    onProgress() { cancel = true }})
  assert.equal(m.runStatus,'cancelled')
  assert.equal(m.rows.filter(r => r.repetition === 1 && r.status === 'solved').length,2)
  assert.ok(m.rows.filter(r => r.repetition > 1).every(r => r.status === 'not_run' && r.reason && r.metrics === null))
  assert.deepEqual(importJSON(exportJSON(m)).manifest,m)
  const stopped = await runExperiment('E4',{count:1,batchMs:0})
  assert.equal(stopped.manifest.runStatus,'limit')
  assert.equal(stopped.history.length,0)
  assert.ok(stopped.manifest.rows.every(r => r.metrics === null))
  assert.deepEqual(importCSV(exportCSV(stopped.manifest)).manifest,stopped.manifest)
})

test('importação estrita, privacidade, escape CSV e limites', async () => {
  const {manifest:m} = await runExperiment('E1',{groups:['E1-40'],count:1,repetitions:1})
  m.rows.find(r => r.status === 'not_run').reason = '=f("aspas",\n2)'
  const wire = exportJSON(m)
  const csv = exportCSV(m)
  assert.match(csv,/"'=f\(""aspas"",\n2\)"/)
  for (const obj of [importJSON(wire),importCSV(csv)]) {
    assert.match(obj.origin,/importado/)
    assert.deepEqual(obj.manifest,m)
  }
  for (const change of [
    x => x.schemaVersion++, x => x.environment.seed = 'segredo', x => x.rows[0].a = '99',
    x => x.rows.pop(), x => x.config.limits.entries = '150001', x => x.createdAt = 'ontem',
    x => x.rows[0].metrics.elapsedMs = -1, x => x.rows[0].metrics.square = '01',
    x => x.rows[0].p = 17, x => x.rows[0].status = 'x', x => x.rows[0].phase = 'search',
    x => x.rows[0].status = 'solved', x => x.rows[0].metrics = null, x => x.rows.push(x.rows[0]),
    x => x.rows.find(r => r.status === 'not_run').metrics = x.rows[0].metrics,
    x => x.rows.find(r => r.status === 'not_run').reason = null, x => x.rows = Array(20001).fill({})
  ]) {
    const bad = JSON.parse(wire)
    change(bad)
    assert.throws(() => importJSON(JSON.stringify(bad)))
  }
  for (const bad of [csv.replace('runId','uuid'), csv+'x', csv.slice(0,-1), '', 'a'.repeat(10*1024*1024+1)]) {
    assert.throws(() => importCSV(bad))
  }
})

test('falha ao estabelecer uma sessão E4 conserva o manifesto', async () => {
  const api = {getRandomValues:b => crypto.getRandomValues(b),subtle:{
    async importKey() { throw new Error('Web Crypto indisponível') }
  }}
  const batch = await runExperiment('E4',{api,count:2,repetitions:1})
  assert.equal(batch.manifest.runStatus,'error')
  assert.equal(batch.history.length,0)
  assert.ok(batch.manifest.rows.every(r => r.metrics === null && r.reason.includes('Web Crypto indisponível')))
  assert.deepEqual(importJSON(exportJSON(batch.manifest)).manifest,batch.manifest)
})
