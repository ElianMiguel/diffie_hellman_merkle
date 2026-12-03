// Algoritmos de grupo sobre resíduos. Nenhuma dependência do protocolo de mensagens.
import {validateGroup, validatePublic, invMod, powMod, ceilSqrt, requireValue} from './math.js'
import {metrics} from './metrics.js'

export const limits = Object.freeze({search:1_000_000n, entries:150_000n, trace:200, taskMs:10_000, batchMs:120_000})
const tables = new WeakMap()
const absent = (status, reason) => ({status, reason, metrics:null, trace:[]})

function groupForDlp(input) {
  requireValue(Object.keys(input).every(k => ['p','g','n','id','factors'].includes(k)), 'Esperado apenas o grupo matemático')
  return validateGroup(input)
}

function task(scope, options, start) {
  const limit = options.traceLimit ?? 0
  const timeout = options.timeoutMs ?? limits.taskMs
  requireValue(Number.isSafeInteger(limit) && limit >= 0 && limit <= limits.trace, 'Limite de traço inválido')
  requireValue(Number.isFinite(timeout) && timeout >= 0 && timeout <= limits.taskMs, 'Prazo inválido')
  const m = metrics(scope)
  const trace = []
  const invocationStart = performance.now()
  function finish(status, reason = null) {
    m.elapsedMs = performance.now() - invocationStart
    return {status, reason, metrics:m, trace}
  }
  return {m, finish, limit, step(data) {
    if (trace.length < limit) trace.push(data)
    else m.traceTruncated = true
  }, stop() {
    if (options.shouldCancel?.()) return finish('cancelled', 'Interrupção solicitada')
    if (performance.now() - start >= timeout) return finish('limit', 'Tempo máximo atingido')
  }}
}

// Agrupa chamadas depois da validação. A verificação do representante ocorre
// após o cronômetro. Métricas de um lote completo são por chamada.
function measure(scope, options, kernel) {
  const batchSize = options.batchSize ?? 1
  requireValue(Number.isSafeInteger(batchSize) && batchSize >= 1 && batchSize <= 100,'Lote temporal inválido')
  const start = performance.now()
  let result
  for (let i=0; i<batchSize; i++) {
    result = undefined
    result = kernel(task(scope,options,start))
    if (!['solved','completed'].includes(result.status)) return result
  }
  result.metrics.elapsedMs = (performance.now() - start) / batchSize
  result.metrics.batchSize = batchSize
  return result
}

function verify(result, group, y, x) {
  if (result.status !== 'solved') return result
  const valid = x >= 0n && x < group.n && powMod(group.g,x,group.p) === y
  if (!valid) return {status:'error', reason:'Verificação independente falhou', metrics:result.metrics,
    trace:result.trace, recoveredValid:false}
  return {...result, x, recoveredValid:true}
}

function budget(value, max) {
  requireValue(typeof value === 'bigint' && value >= 0n && value <= max, 'Orçamento fora da faixa')
  return value
}

/** Busca padrão inclui zero. maxExponent explicita uma política pública 1..L. */
export function exhaustive(input, y, options = {}) {
  try {
    const group = groupForDlp(input)
    if (group.id === 'R') return absent('not_run','R reservado à referência teórica')
    validatePublic(y,group,{allowIdentity:true})
    const maxMul = budget(options.maxMul ?? limits.search, limits.search)
    const restricted = options.maxExponent !== undefined
    const last = restricted ? options.maxExponent : group.n - 1n
    requireValue(typeof last === 'bigint' && last >= 1n && last < group.n, 'Política inválida')
    if (last > maxMul && options.maxMul === undefined) return absent('limit','Pior caso excede orçamento')
    const result = measure('exhaustive',options,run => {
      let value = 1n
      for (let x = 0n; x <= last; x++) {
        const stopped = run.stop()
        if (stopped) return stopped
        if (!restricted || x > 0n) {
          run.m.compare++
          const hit = value === y
          if (run.limit) run.step({x,value,hit})
          if (hit) return {...run.finish('solved'),x}
        }
        if (x < last) {
          if (run.m.mul >= maxMul) return run.finish('limit','Orçamento de multiplicações')
          value = value * group.g % group.p
          run.m.mul++
        }
      }
      return run.finish('invalid','Sem representante no domínio da política')
    })
    return verify(result,group,y,result.x)
  } catch (e) { return absent('invalid',e.message) }
}

function tableId(group, m) {
  return ['BSGS/v1',group.p,group.g,group.n,m].join('/')
}

/** O handle imutável identifica uma Map privada, descartável por GC. */
export function prepareBsgs(input, options = {}) {
  try {
    const group = groupForDlp(input)
    if (group.id === 'R') return absent('not_run','R reservado à referência teórica')
    const m = ceilSqrt(group.n)
    if (m > budget(options.maxEntries ?? limits.entries, limits.entries)) return absent('limit','Limite de entradas')
    const id = tableId(group,m)
    const result = measure('prepare',options,run => {
      const table = new Map()
      let value = 1n
      for (let j=0n; j<m; j++) {
        const stopped = run.stop()
        if (stopped) return stopped
        table.set(value,j)
        run.m.insert++
        run.m.peakEntries++
        if (run.limit) run.step({j,value})
        value = value * group.g % group.p
        run.m.mul++
      }
      const factor = invMod(value,group.p)
      run.m.inverse++
      return {...run.finish('completed'), table, factor}
    })
    if (result.status !== 'completed') return result
    const {table,factor,...phase} = result
    const prepared = Object.freeze({id,m,factor,group})
    tables.set(prepared,table)
    return {...phase,prepared}
  } catch (e) { return absent('invalid',e.message) }
}

export function solveBsgs(prepared, y, options = {}) {
  try {
    const table = tables.get(prepared)
    requireValue(table, 'Tabela incompleta ou desconhecida')
    const {group,m,factor,id} = prepared
    if (options.group) requireValue(id === tableId(groupForDlp(options.group),m), 'Tabela incompatível')
    validatePublic(y,group,{allowIdentity:true})
    const rows = (group.n + m - 1n) / m
    const result = measure('query',options,run => {
      run.m.peakEntries = m
      let value = y
      for (let i=0n; i<rows; i++) {
        const stopped = run.stop()
        if (stopped) return stopped
        const j = table.get(value)
        run.m.lookup++
        if (run.limit) run.step({i,value,j:j ?? null})
        if (j !== undefined) return {...run.finish('solved'),x:i*m+j}
        if (i+1n < rows) {
          value = value * factor % group.p
          run.m.mul++
        }
      }
      return run.finish('error','Tabela esgotada sem solução')
    })
    return verify(result,group,y,result.x)
  } catch (e) { return absent('invalid',e.message) }
}

/** Cache da demonstração. Cada lote científico constrói suas próprias tabelas. */
export function createBsgsCache() {
  let current
  return Object.freeze({
    prepare(input, options = {}) {
      let group, maxEntries
      try {
        group = groupForDlp(input)
        maxEntries = budget(options.maxEntries ?? limits.entries,limits.entries)
      } catch (error) { return absent('invalid',error.message) }
      const m = ceilSqrt(group.n)
      if (current?.id === tableId(group,m) && m <= maxEntries) {
        return {...absent('not_run','Tabela compatível já preparada'),prepared:current,reused:true}
      }
      current = undefined
      const result = prepareBsgs(group,options)
      current = result.prepared
      return {...result,reused:false}
    },
    clear() { current = undefined }
  })
}

/** Mensagem de dados clonáveis. O Worker da Fase 5 poderá despachá-la. */
export function makeDlpJob(jobId, input, y, algorithm, {maxExponent} = {}) {
  requireValue(Number.isSafeInteger(jobId) && jobId >= 1, 'ID de tarefa inválido')
  requireValue(['exhaustive','bsgs'].includes(algorithm), 'Algoritmo inválido')
  const {p,g,n} = groupForDlp(input)
  validatePublic(y,{p,g,n},{allowIdentity:true})
  const payload = {group:{p,g,n},target:y,algorithm}
  if (maxExponent !== undefined) {
    requireValue(algorithm === 'exhaustive' && typeof maxExponent === 'bigint' &&
      maxExponent >= 1n && maxExponent < n, 'Política da tarefa inválida')
    payload.maxExponent = maxExponent
  }
  return {version:1,jobId,type:'solveDlp',payload}
}
