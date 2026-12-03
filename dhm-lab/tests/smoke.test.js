import test from 'node:test'
import assert from 'node:assert/strict'
import {presets} from '../src/presets.js'
import {demoExponents, createSession, publicSnapshot, sendMessage, observe, closeSession} from '../src/dhm.js'
import {runExperiment, amortization, fixtureCases} from '../src/experiments.js'
import {powMod} from '../src/math.js'
import {exportJSON, importJSON, exportCSV, importCSV} from '../src/results.js'

test('smoke — sessão X, mensagem UTF-8 e histórico público', async t => {
  const s = await createSession(presets.X,demoExponents.X)
  const {received,packet} = await sendMessage(s,'A>B','Álgebra 🔐')
  const record = publicSnapshot(s)
  assert.deepEqual([record.A,record.B],[4204301n,10502970n])
  assert.equal(observe(s,'A').secret,7522834n)
  assert.equal(observe(s,'B').secret,7522834n)
  assert.equal(received,'Álgebra 🔐')
  assert.equal(record.packets.length,1)
  assert.equal(record.packets[0].ciphertextTagHex.length, (Buffer.byteLength(received)+16)*2)
  assert.deepEqual(record.packets[0],packet)
  closeSession(s)
  t.diagnostic('X · A=4204301, B=10502970, S=7522834 · Bob recebeu “Álgebra 🔐” · 1 pacote público')
})

for (const study of ['E1','E2','E3','E4']) {
  test('smoke — '+study+' reduzido com round-trip de resultados', async t => {
    const groups = study === 'E1' ? ['E1-12'] : undefined
    const {manifest:m} = await runExperiment(study,{groups,count:2,repetitions:1})
    assert.equal(m.runStatus,'completed')
    assert.ok(m.rows.every(r => r.status === 'completed' || r.status === 'solved'))
    const cases = fixtureCases(study,groups,2)
    for (const c of cases) {
      const rows = m.rows.filter(r => r.caseId === c.caseId)
      assert.ok(rows.length > 0)
      assert.ok(rows.every(r => r.target === powMod(c.group.g,c.a,c.group.p)))
      assert.ok(rows.every(r => r.degenerate === (c.a*c.b % c.group.n === 0n)))
      const search = rows.find(r => r.phase === 'search')
      if (search) assert.equal(search.metrics.mul,c.a)
      if (study === 'E1') {
        const cost = (base,e) => powMod(base,e,c.group.p,{}).mul
        const A = rows[0].target, B = powMod(c.group.g,c.b,c.group.p)
        assert.equal(rows.find(r => r.phase === 'one_power').metrics.mul,cost(c.group.g,c.a))
        assert.equal(rows.find(r => r.phase === 'four_powers').metrics.mul,
          cost(c.group.g,c.a)+cost(c.group.g,c.b)+cost(B,c.a)+cost(A,c.b))
        assert.ok(rows.filter(r => r.phase === 'additional_power').every(r => r.metrics.mul === cost(B,c.a)))
      }
    }
    assert.deepEqual(importCSV(exportCSV(m)).manifest,m)
    assert.deepEqual(importJSON(exportJSON(m)).manifest,m)
    t.diagnostic(study+' · '+cases.length+' instâncias · '+m.rows.length+' linhas verificadas')
    if (study === 'E4') {
      const cost = amortization(m.rows,1,[1,2])[1]
      assert.equal(cost.saved,cost.P)
      t.diagnostic('N=2 · independente='+cost.independent+' · reutilizado='+cost.reused+' · P='+cost.P+' multiplicações')
    }
  })
}
