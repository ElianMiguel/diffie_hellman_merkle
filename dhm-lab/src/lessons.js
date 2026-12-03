import {presets} from './presets.js'
import {powMod, subgroupCycle} from './math.js'
import {exhaustive, prepareBsgs, solveBsgs} from './attacks.js'

// Exercícios fixos e independentes dos registros de comunicação.
export function logarithm() {
  const g = presets.D1
  const search = exhaustive(g,17n,{traceLimit:12})
  const prep = prepareBsgs(g,{traceLimit:12})
  const query = solveBsgs(prep.prepared,17n,{traceLimit:12})
  if (!search.recoveredValid || !query.recoveredValid || search.x !== query.x) throw Error('Divergência no exercício')
  return {x:query.x, value:powMod(g.g,query.x,g.p),mul:search.metrics.mul,compare:search.metrics.compare,
    P:prep.metrics.mul,inverse:prep.metrics.inverse,Q:query.metrics.mul,lookups:query.metrics.lookup,
    m:prep.prepared.m,hit:query.trace.at(-1),babies:prep.trace}
}

export function cycles(own) {
  const group=own ? presets.D2b : presets.D2a
  return {group,...subgroupCycle(group)}
}

export function precompute(cache) {
  const g=presets.D1
  const targets=[8n,17n,19n,4n,10n]
  // Cada comparação mede uma preparação nova inclusive na estratégia compartilhada.
  cache?.clear()
  const common=cache ? cache.prepare(g) : prepareBsgs(g)
  const P=common.metrics.mul
  let cold=0n, shared=P
  const rows=targets.map((target,index)=>{
    const prep=prepareBsgs(g)
    const independent=solveBsgs(prep.prepared,target)
    const reused=solveBsgs(common.prepared,target)
    if (!independent.recoveredValid || !reused.recoveredValid || independent.x!==reused.x) throw Error('Consulta divergente')
    cold+=prep.metrics.mul+independent.metrics.mul
    shared+=reused.metrics.mul
    if(cold-shared!==BigInt(index)*P)throw Error('Identidade de custo inválida')
    return [index+1,target,prep.metrics.mul,index===0?P:0n,reused.metrics.mul,cold,shared]
  })
  return {P,rows,cold,shared,saved:cold-shared}
}
