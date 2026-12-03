// Leitura estritamente local. Validar as formas persistidas antes de restaurar BigInt.
import {presets} from './presets.js'
import {counts} from './metrics.js'
import {requireValue,validatePublic} from './math.js'

const MAX_BYTES = 10 * 1024 * 1024
const MAX_ROWS = 20000
const header = ['schemaVersion','appVersion','runId','experimentId','createdAt','environment','config','runStatus']
const fields = ['caseId','groupId','p','g','n','target','policy','sessionId','degenerate','algorithm','strategy','phase',
  'repetition','status','recoveredValid','reason']
const metricFields = [...counts,'batchSize','elapsedMs','timingScope','traceTruncated']
const columns = [...header,...fields,...metricFields]
const encoder = new TextEncoder()
const stringify = obj => JSON.stringify(obj, (_,v) => typeof v === 'bigint' ? v.toString() : v)
const check = (v,field) => requireValue(v,'Resultado inválido (' + field + ')')

function keys(obj,list) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).length === list.length &&
    list.every(k => Object.hasOwn(obj,k)),list.join(', '))
}
function one(v,list) { check(list.includes(v),String(v).slice(0,100)) }
function int(v,min,max) { check(Number.isSafeInteger(v) && v >= min && v <= max,'inteiro') }
function str(v,max) { check(typeof v === 'string' && v.length > 0 && v.length <= max,'texto') }
function decimal(v,max = 18) {
  str(v,max)
  check(/^(0|[1-9][0-9]*)$/.test(v),'decimal')
  return BigInt(v)
}
function size(text) {
  check(typeof text === 'string' && text.length <= MAX_BYTES && encoder.encode(text).length <= MAX_BYTES,'10 MiB')
}

function validateConfig(c,study) {
  keys(c,['groups','count','repetitions','warmup','batchSize','allow36','fixtures','sampling','dispersion','limits'])
  check(Array.isArray(c.groups) && c.groups.length > 0 && c.groups.length <= 8 && new Set(c.groups).size === c.groups.length,'grupos')
  for (const id of c.groups) {
    check(Object.hasOwn(presets,id) && (study === 'E1' ? id.startsWith('E1-') :
      study === 'E2' ? ['X','X-fraco'].includes(id) : id === 'X'),'grupo do estudo')
  }
  int(c.count,1,study === 'E1' ? 12 : 30)
  int(c.warmup,1,3)
  int(c.repetitions,1,3)
  int(c.batchSize,1,100)
  check(typeof c.allow36 === 'boolean' && c.fixtures === 'scientific-v1' && c.sampling === 'prefix-per-stratum' && c.dispersion === 'min-max','metodologia')
  keys(c.limits,['search','entries','trace','taskMs','batchMs'])
  check(decimal(c.limits.search) <= 1_000_000n && decimal(c.limits.entries) <= 150_000n,'orçamento')
  int(c.limits.trace,0,200)
  int(c.limits.taskMs,0,10000)
  int(c.limits.batchMs,0,120000)
}

function validateRow(row, m) {
  keys(row,[...fields,'metrics'])
  one(row.groupId,m.config.groups)
  const group = presets[row.groupId]
  for (const key of ['p','g','n']) check(decimal(row[key]) === group[key],key)
  const y = decimal(row.target)
  check(y > 1n && y < group.p,'alvo')
  one(row.policy,m.experimentId === 'E3' ? ['restricted','full'] : ['full'])
  const prefix = [m.experimentId,row.groupId,row.policy,''].join('/')
  str(row.caseId,128)
  check(row.caseId.startsWith(prefix),'caseId')
  const index = decimal(row.caseId.slice(prefix.length),3)
  check(index >= 1n && index <= BigInt(m.config.count),'índice de instância')
  if (m.experimentId === 'E4') {
    check((row.status === 'not_run' && row.sessionId === null) ||
      (typeof row.sessionId === 'string' && /^[a-f0-9]{32}$/.test(row.sessionId)),'sessão')
    one(row.strategy,['independent','reused'])
    one(row.algorithm,['bsgs'])
  } else {
    check(row.sessionId === null && row.strategy === 'individual','estratégia')
    const algorithms = {E1:['dhm','exhaustive','bsgs'], E2:['exhaustive','bsgs'], E3:['exhaustive']}
    one(row.algorithm,algorithms[m.experimentId])
  }
  check(typeof row.degenerate === 'boolean','degeneração')
  int(row.repetition,1,m.config.repetitions)
  const phases = {dhm:['one_power','four_powers'],exhaustive:['search'],bsgs:['prepare','query']}
  if (m.experimentId === 'E1' && row.algorithm !== 'dhm') phases[row.algorithm].push('additional_power')
  one(row.phase,phases[row.algorithm])
  one(row.status,['solved','completed','invalid','limit','cancelled','error','not_run'])
  const success = ['solved','completed'].includes(row.status)
  if (success) {
    check(row.reason === null && row.metrics !== null,'resultado concluído')
    check((row.status === 'solved') === ['query','search'].includes(row.phase),'estado da fase')
  } else str(row.reason,1024)
  check(row.status === 'solved' ? row.recoveredValid === true :
    row.recoveredValid === null || (row.status === 'error' && row.recoveredValid === false),'verificação')
  if (row.metrics !== null) {
    check(row.status !== 'not_run','métricas de fase ausente')
    keys(row.metrics,metricFields)
    int(row.metrics.batchSize,1,m.config.batchSize)
    for (const key of counts) decimal(row.metrics[key])
    check(BigInt(row.metrics.square) <= BigInt(row.metrics.mul),'quadraturas')
    check(Number.isFinite(row.metrics.elapsedMs) && row.metrics.elapsedMs >= 0,'tempo')
    const scopes = {one_power:'power',additional_power:'power',four_powers:'four_powers',search:'exhaustive',prepare:'prepare',query:'query'}
    check(row.metrics.timingScope === scopes[row.phase] && typeof row.metrics.traceTruncated === 'boolean','escopo temporal')
  }
}

function validate(m) {
  keys(m,[...header,'rows'])
  check(m.schemaVersion === 1,'versão')
  str(m.appVersion,32)
  check(/^\d+\.\d+\.\d+$/.test(m.appVersion),'versão do aplicativo')
  check(typeof m.runId === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(m.runId),'id')
  one(m.experimentId,['E1','E2','E3','E4'])
  str(m.createdAt,32)
  check(Number.isFinite(Date.parse(m.createdAt)) && new Date(m.createdAt).toISOString() === m.createdAt,'data ISO')
  one(m.runStatus,['completed','partial','limit','cancelled','error'])
  keys(m.environment,['runtime','userAgent','os','cpu'])
  str(m.environment.runtime,1024)
  for (const v of Object.values(m.environment)) if (v !== null) str(v,1024)
  validateConfig(m.config,m.experimentId)
  check(Array.isArray(m.rows) && m.rows.length > 0 && m.rows.length <= MAX_ROWS,'linhas')
  const expected = {E1:7, E2:3, E3:2, E4:3}
  const perRepetition = expected[m.experimentId]*m.config.count*m.config.groups.length + (m.experimentId === 'E4' ? 1 : 0)
  check(m.rows.length === perRepetition*m.config.repetitions,'fases ausentes ou excedentes')
  const ids = new Set()
  const cases = new Map()
  for (const row of m.rows) {
    validateRow(row,m)
    const properties = [row.target,row.sessionId,row.degenerate].join('/')
    if (cases.has(row.caseId)) check(cases.get(row.caseId) === properties,'instância divergente')
    else {
      validatePublic(BigInt(row.target),presets[row.groupId])
      cases.set(row.caseId,properties)
    }
    if (row.strategy === 'reused' && row.phase === 'prepare') check(row.caseId.endsWith('/1'),'preparação compartilhada')
    if (m.runStatus === 'completed') one(row.status,['completed','solved','not_run'])
    const id = [row.caseId,row.algorithm,row.strategy,row.phase,row.repetition].join('/')
    check(!ids.has(id),'linha duplicada')
    ids.add(id)
  }
}

export function exportJSON(manifest) {
  const text = stringify(manifest)
  size(text)
  validate(JSON.parse(text))
  return text
}

function imported(m) {
  validate(m)
  for (const key of ['search','entries']) m.config.limits[key] = BigInt(m.config.limits[key])
  for (const row of m.rows) {
    for (const key of ['p','g','n','target']) row[key] = BigInt(row[key])
    if (row.metrics) for (const key of counts) row.metrics[key] = BigInt(row.metrics[key])
  }
  return {origin:'medido anteriormente — arquivo importado',manifest:m}
}

export function importJSON(text) {
  size(text)
  return imported(JSON.parse(text))
}

function escaped(v) {
  if (v === null) return ''
  let text = typeof v === 'object' ? stringify(v) : String(v)
  if (/^(?:\s*[=+@-]|['\t\r\n])/.test(text)) text = "'" + text
  return '"' + text.replaceAll('"','""') + '"'
}

export function exportCSV(manifest) {
  const m = JSON.parse(exportJSON(manifest))
  const metadata = header.map(k => escaped(m[k]))
  const lines = [columns.join(',')]
  for (const row of m.rows) lines.push([...metadata,...fields.map(k => escaped(row[k])),
    ...metricFields.map(k => escaped(row.metrics?.[k] ?? null))].join(','))
  const text = lines.join('\r\n')
  size(text)
  return text
}

// Lê uma linha por vez para limitar alocações, inclusive com quebras dentro de aspas.
function* csvRecords(text) {
  let row = [], cell = '', quoted = false, closed = false
  for (let i=0; i<=text.length; i++) {
    const c = text[i]
    if (quoted) {
      check(c !== undefined,'aspas abertas')
      if (c !== '"') cell += c
      else if (text[i+1] === '"') { cell += '"'; i++ }
      else { quoted = false; closed = true }
    } else if ([',','\n','\r',undefined].includes(c)) {
      check(row.length < columns.length,'colunas em excesso')
      row.push(cell.startsWith("'") ? cell.slice(1) : cell)
      cell = ''
      closed = false
      if (c !== ',') {
        if (c === '\r' && text[i+1] === '\n') i++
        yield row
        row = []
      }
    } else {
      check(!closed,'texto após aspas')
      if (c === '"') { check(!cell,'aspas inesperadas'); quoted = true }
      else cell += c
    }
  }
}

export function importCSV(text) {
  size(text)
  const records = csvRecords(text.replace(/\r?\n$/,''))
  const names = records.next().value
  check(JSON.stringify(names) === JSON.stringify(columns),'cabeçalho')
  let m, metadata
  for (const values of records) {
    check(values.length === columns.length,'quantidade de colunas')
    const head = values.slice(0,header.length)
    if (!m) {
      metadata = JSON.stringify(head)
      m = Object.fromEntries(header.map((k,i) => [k,head[i]]))
      check(m.schemaVersion === '1','versão CSV')
      m.schemaVersion = 1
      m.config = JSON.parse(m.config)
      m.environment = JSON.parse(m.environment)
      m.rows = []
    } else check(JSON.stringify(head) === metadata,'manifestos divergentes')
    check(m.rows.length < MAX_ROWS,'linhas')
    const row = Object.fromEntries(fields.map((k,i) => [k,values[header.length+i]]))
    for (const k of ['degenerate','recoveredValid','repetition']) row[k] = JSON.parse(row[k] || 'null')
    for (const k of ['reason','sessionId']) if (row[k] === '') row[k] = null
    const raw = values.slice(-metricFields.length)
    row.metrics = null
    if (raw.some(Boolean)) {
      row.metrics = Object.fromEntries(metricFields.map((k,i) => [k,raw[i]]))
      for (const k of ['elapsedMs','batchSize','traceTruncated']) row.metrics[k] = JSON.parse(row.metrics[k])
    }
    m.rows.push(row)
  }
  check(m,'manifesto vazio')
  return imported(m)
}
