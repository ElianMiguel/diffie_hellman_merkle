import fixtureFile from '../fixtures/scientific-v1.json' with {type:'json'}
import {presets, E1} from './presets.js'
import {powMod, requireValue, validateGroup} from './math.js'
import {createSession, publicSnapshot, sendMessage, closeSession} from './dhm.js'
import {limits, exhaustive, prepareBsgs, solveBsgs} from './attacks.js'
import {metrics, sumMetrics} from './metrics.js'

export const appVersion = '0.5.0'
export const fixtureVersion = 'scientific-v1'
const series = structuredClone(fixtureFile.series)
const noRun = reason => ({status:'not_run', reason, metrics:null})
const allGroups = {E1:E1.map(g => g.id), E2:['X','X-fraco'], E3:['X'], E4:['X']}

/** Cópia opt-in para o controlador experimental. Nunca repassar ao algoritmo DLP. */
export function fixtureCases(study, groupIds = allGroups[study], count = study === 'E1' ? 12 : 30) {
  requireValue(Object.hasOwn(allGroups,study) && Array.isArray(groupIds) && groupIds.length > 0 &&
    new Set(groupIds).size === groupIds.length && groupIds.every(id => allGroups[study].includes(id)), 'Seleção de grupos inválida')
  integer(count,1,study === 'E1' ? 12 : 30)
  const cases = []
  for (const id of groupIds) for (const policy of study === 'E3' ? ['full','restricted'] : ['full']) {
    const key = [study,id,policy].join('/')
    const group = validateGroup(presets[id])
    const max = policy === 'restricted' ? 255n : group.n - 1n
    for (const [i, pair] of series[key].slice(0,count).entries()) {
      const [a,b] = pair.map(BigInt)
      requireValue(a >= 1n && a <= max && b >= 1n && b < group.n, 'Fixture fora do domínio')
      cases.push({caseId:key + '/' + (i+1), group, policy, a,b})
    }
  }
  requireValue(cases.length <= 100,'Limite de 100 sessões')
  return cases
}

function integer(x,min,max) {
  requireValue(Number.isSafeInteger(x) && x >= min && x <= max, 'Configuração numérica inválida')
  return x
}

export function eligibility(study, group, algorithm, allow36 = false) {
  if (study !== 'E1') return null
  const bits = group.p.toString(2).length
  if (bits >= 40) return 'Matriz E1 de 40 bits, somente exponenciação'
  if (algorithm === 'exhaustive' && bits > 20) return 'Busca fora da matriz E1'
  if (algorithm === 'bsgs' && bits === 36 && !allow36) return 'BSGS de 36 bits aguarda calibração'
  return null
}

function environment(details = {}) {
  const node = globalThis.process
  return {runtime:node?.versions?.node ? 'Node.js ' + node.versions.node : navigator.userAgent,
    userAgent:globalThis.navigator?.userAgent ?? null, os:node?.platform ?? details.os ?? null,
    cpu:details.cpu ?? null}
}

/** Cronometragem externa de um lote de exponenciações, com contagens por chamada. */
function measuredPower(base, e, p, batchSize) {
  let last
  const start = performance.now()
  for (let i=0; i<batchSize; i++) last = powMod(base,e,p,{})
  const elapsed = performance.now() - start
  const m = metrics('power')
  m.mul = last.mul
  m.square = last.square
  m.batchSize = batchSize
  m.elapsedMs = elapsed / batchSize
  return {status:'completed', value:last.value, metrics:m}
}

async function makeCases(study, config, history, control, api) {
  const cases = fixtureCases(study,config.groups,config.count)
  for (const c of cases) {
    const {group,a,b} = c
    c.A = powMod(group.g,a,group.p)
    c.B = powMod(group.g,b,group.p)
    if (study === 'E4' && !control.reason()) {
      let session
      try {
        session = await createSession(group,{a,b,api})
        await sendMessage(session,'A>B','Amostra ' + c.caseId)
        const record = publicSnapshot(session)
        history.push(record)
        c.A = record.A
        c.B = record.B
        c.sessionId = record.id
      } catch (error) {
        control.fail('Falha na criação da amostra ' + c.caseId + ' (' + error.message + ')')
      } finally {
        if (session) closeSession(session)
      }
    }
    c.degenerate = powMod(c.B,a,group.p) === 1n
  }
  return cases
}

function createRow(c, algorithm, strategy, phase, repetition, result) {
  const {p,g,n,id:groupId} = c.group
  return {caseId:c.caseId, groupId, p,g,n, target:c.A, policy:c.policy, sessionId:c.sessionId ?? null,
    degenerate:c.degenerate, algorithm,strategy,phase,repetition,status:result.status,metrics:result.metrics,
    recoveredValid:result.recoveredValid ?? null,reason:result.reason ?? null}
}

function runCase(c, study, rep, config, control, emit) {
  const {a,b,A,B,group} = c
  const timing = {...control.options,batchSize:group.n <= 2048n ? config.batchSize : 1}
  const record = (alg,phase,result) => emit(createRow(c,alg,'individual',phase,rep,result))
  const power = (base, exponent) => measuredPower(base,exponent,group.p,config.batchSize)
  if (study === 'E1') {
    const halted = control.reason()
    if (halted) {
      record('dhm','one_power',noRun(halted))
      record('dhm','four_powers',noRun(halted))
    } else {
      const one = power(group.g,a), two = power(group.g,b)
      const sa = power(B,a), sb = power(A,b)
      requireValue(sa.value === sb.value && one.value === A && two.value === B,'DHM divergente')
      record('dhm','one_power',one)
      record('dhm','four_powers',{status:'completed',metrics:sumMetrics([one,two,sa,sb].map(x => x.metrics),'four_powers')})
    }
  }
  const order = study === 'E3' ? ['exhaustive'] : rep % 2 ? ['exhaustive','bsgs'] : ['bsgs','exhaustive']
  for (const alg of order) {
    const reason = control.reason() ?? eligibility(study,group,alg,config.allow36)
    let answer
    if (alg === 'exhaustive') {
      const options = {...timing}
      if (c.policy === 'restricted') options.maxExponent = 255n
      answer = reason ? noRun(reason) : exhaustive(group,A,options)
      record(alg,'search',answer)
    } else {
      const prep = reason ? noRun(reason) : prepareBsgs(group,timing)
      record(alg,'prepare',prep)
      answer = prep.prepared ? solveBsgs(prep.prepared,A,timing) : noRun(prep.reason)
      record(alg,'query',answer)
    }
    if (study === 'E1') {
      // Somente custo da potência adicional. O manifesto contém exclusivamente métricas.
      const halted = control.reason()
      const extra = answer.recoveredValid && !halted ? power(B,answer.x) : noRun(halted ?? answer.reason)
      record(alg,'additional_power',extra)
    }
  }
}

function precomputation(cases, rep, control, emit) {
  const strategies = rep % 2 ? ['independent','reused'] : ['reused','independent']
  for (const strategy of strategies) {
    let prep
    for (const c of cases) {
      const record = (phase,r) => emit(createRow(c,'bsgs',strategy,phase,rep,r))
      const reason = control.reason()
      if (strategy === 'independent' || !prep) {
        prep = reason ? noRun(reason) : prepareBsgs(c.group,control.options)
        record('prepare',prep)
      }
      const result = reason || !prep.prepared ? noRun(reason ?? prep.reason)
        : solveBsgs(prep.prepared,c.A,{...control.options,group:c.group})
      record('query',result)
      if (strategy === 'independent') prep = undefined
    }
  }
}

/** count reduz somente o prefixo de cada estrato. Aquecimento descartado. */
export async function runExperiment(study, options = {}) {
  requireValue(Object.hasOwn(allGroups,study),'Estudo desconhecido')
  const config = {groups:[...(options.groups ?? allGroups[study])],count:options.count ?? (study === 'E1' ? 12 : 30),
    repetitions:integer(options.repetitions ?? 3,1,3), warmup:integer(options.warmup ?? 1,1,3),
    batchSize:integer(options.batchSize ?? 8,1,100),allow36:options.allow36 ?? false,
    fixtures:fixtureVersion, sampling:'prefix-per-stratum', dispersion:'min-max', limits:{...limits}}
  requireValue(typeof config.allow36 === 'boolean','Calibração inválida')
  const batchMs = integer(options.batchMs ?? limits.batchMs,0,limits.batchMs)
  config.limits.batchMs = batchMs
  const history = []
  const rows = []
  const manifest = {schemaVersion:1,appVersion,runId:crypto.randomUUID(),experimentId:study,
    createdAt:new Date().toISOString(), environment:environment(options.environment),config,runStatus:'completed',rows}
  const deadline = performance.now() + batchMs
  let stopped, failure
  const reason = () => {
    if (!stopped && options.shouldCancel?.()) stopped = 'cancelled'
    if (!stopped && performance.now() >= deadline) stopped = 'limit'
    if (stopped === 'error') return failure
    if (stopped) return stopped === 'limit' ? 'Prazo do lote atingido' : 'Lote interrompido'
    return null
  }
  const control = {reason, options:{shouldCancel:() => !!reason()},
    fail(message) { stopped = 'error'; failure = message }}
  const cases = await makeCases(study,config,history,control,options.api)
  // Mesma matriz de fases, com métricas ausentes, para encerramento preemptivo.
  if (options.onPlan) {
    const pending = {reason:() => 'Aguardando execução', options:{}}
    const plan = []
    for (let rep=1; rep<=config.repetitions; rep++) {
      const append = row => plan.push(row)
      if (study === 'E4') precomputation(cases,rep,pending,append)
      else for (const c of cases) runCase(c,study,rep,config,pending,append)
    }
    options.onPlan({...manifest,runStatus:'partial',rows:plan})
  }
  let incomplete = false
  for (let rep = 1-config.warmup; rep <= config.repetitions; rep++) {
    const emit = row => {
      if (rep <= 0) return
      if (!['completed','solved','not_run'].includes(row.status)) incomplete = true
      rows.push(row)
      options.onRow?.(rows.length-1,row)
    }
    if (study === 'E4') precomputation(cases,rep,control,emit)
    else for (const c of cases) runCase(c,study,rep,config,control,emit)
    if (rep > 0) options.onProgress?.({repetition:rep,rows:rows.length,status:stopped ?? 'running'})
    await new Promise(resolve => setTimeout(resolve,0))
  }
  manifest.runStatus = stopped ?? (incomplete ? 'partial' : 'completed')
  return {manifest,history}
}

function stats(values) {
  const sorted = [...values].sort((a,b) => a-b)
  const mid = Math.floor(sorted.length/2)
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid-1] + sorted[mid]) / 2
  return {median,min:sorted[0],max:sorted.at(-1)}
}

/** Primeiro resume repetições por instância, depois as medianas entre instâncias. */
export function summarize(rows) {
  const groups = new Map()
  for (const row of rows) {
    if (!['solved','completed'].includes(row.status)) continue
    const key = [row.groupId,row.policy,row.algorithm,row.strategy,row.phase].join('/')
    if (!groups.has(key)) groups.set(key,new Map())
    const cases = groups.get(key)
    if (!cases.has(row.caseId)) cases.set(row.caseId,[])
    cases.get(row.caseId).push(row)
  }
  return [...groups].map(([series,cases]) => {
    const instances = [...cases].map(([caseId, repeats]) => ({caseId, mul:repeats[0].metrics.mul,
      repetitions:repeats.length, elapsedMs:stats(repeats.map(r => r.metrics.elapsedMs))}))
    const mul = instances.map(i => BigInt(i.mul)).sort((a,b) => a < b ? -1 : a > b ? 1 : 0)
    const mid = Math.floor(mul.length/2)
    const median = mul.length % 2 ? {numerator:mul[mid], denominator:1n}
      : {numerator:mul[mid-1]+mul[mid], denominator:2n}
    return {series,instances, mul:{median,min:mul[0],max:mul.at(-1)},elapsedMs:stats(instances.map(i => i.elapsedMs.median))}
  })
}

export function amortization(rows, repetition, prefixes = [1,5,10,20,30]) {
  const selected = rows.filter(r => r.strategy !== 'individual' && r.repetition === repetition)
  const queries = strategy => selected.filter(r => r.strategy === strategy && r.phase === 'query')
  const independent = queries('independent'), reused = queries('reused')
  requireValue(independent.length === reused.length && independent.every((r,i) =>
    r.caseId === reused[i].caseId && r.target === reused[i].target && r.sessionId === reused[i].sessionId),'Alvos divergentes')
  return prefixes.filter(n => n <= reused.length).map(n => {
    integer(n,1,100)
    const ids = new Set(reused.slice(0,n).map(r => r.caseId))
    const subset = selected.filter(r => ids.has(r.caseId))
    if (subset.some(r => !['completed','solved'].includes(r.status))) return {n,status:'not_run',reason:'Prefixo incompleto'}
    const preps = subset.filter(r => r.phase === 'prepare')
    const common = preps.filter(r => r.strategy === 'reused')
    requireValue(common.length === 1 && ids.size === n,'Preparação reutilizada ou prefixo inválido')
    requireValue(reused.slice(0,n).every((r,i) => r.metrics.mul === independent[i].metrics.mul),'Custos individuais divergentes')
    const P = BigInt(common[0].metrics.mul)
    requireValue(preps.length === n+1 && preps.every(r => BigInt(r.metrics.mul) === P),'Custos de preparação divergentes')
    const cost = strategy => subset.filter(r => r.strategy === strategy).reduce((s,r) => s + BigInt(r.metrics.mul),0n)
    const cold = cost('independent'), shared = cost('reused')
    const saved = cold-shared
    requireValue(saved === BigInt(n-1)*P,'Identidade de amortização violada')
    return {n,status:'completed',P,independent:cold,reused:shared,saved,mean:{numerator:shared,denominator:BigInt(n)}}
  })
}
