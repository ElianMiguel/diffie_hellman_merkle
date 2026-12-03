import { presets } from './presets.js'

const bound = 1n << 40n
const validated = new WeakSet()
const presetCache = new Map()

export function requireValue(condition, message) {
  if (!condition) throw new RangeError(message)
}

export function parseCustom(text) {
  requireValue(typeof text === 'string' && text.length <= 13 && /^(0|[1-9][0-9]*)$/.test(text), 'Decimal inválido')
  const value = BigInt(text)
  requireValue(value < bound, 'Limite de 40 bits')
  return value
}

export function mod(x, p) {
  requireValue(typeof x === 'bigint' && typeof p === 'bigint' && p > 0n, 'Módulo inválido')
  const r = x % p
  return r < 0n ? r + p : r
}

export function invMod(x, p) {
  let a = mod(x, p), b = p
  let u = 1n, v = 0n
  while (b) {
    const q = a / b
    const remainder = a % b
    const coefficient = u - q * v
    a = b
    b = remainder
    u = v
    v = coefficient
  }
  requireValue(p > 1n && a === 1n, 'Inverso inexistente')
  return mod(u, p)
}

/** Sem opções retorna BigInt. Com opções retorna valor, contagens e traço. */
export function powMod(base, exponent, p, options) {
  requireValue(typeof exponent === 'bigint' && exponent >= 0n, 'Expoente inválido')
  const reduced = mod(base, p)
  const bits = exponent.toString(2)
  const limit = options?.traceLimit ?? 0
  requireValue(Number.isInteger(limit) && limit >= 0 && limit <= 200, 'Limite de traço inválido')
  const trace = []
  let value = exponent ? reduced : 1n % p
  let mul = 0n, square = 0n
  for (let bit = 1; bit < bits.length; bit++) {
    value = value * value % p
    if (options) {
      square++
      mul++
      if (trace.length < limit) trace.push({bit, operation: 'square', value})
    }
    if (bits[bit] === '1') {
      value = value * reduced % p
      if (options) {
        mul++
        if (trace.length < limit) trace.push({bit, operation: 'multiply', value})
      }
    }
  }
  return options ? {value, mul, square, trace, traceTruncated: limit > 0 && mul > BigInt(limit)} : value
}

export function ceilSqrt(n) {
  requireValue(typeof n === 'bigint' && n >= 0n, 'Radicando inválido')
  if (n < 2n) return n
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2))
  for (;;) {
    const next = (x + n / x) / 2n
    if (next >= x) return x * x === n ? x : x + 1n
    x = next
  }
}

function small(x) {
  requireValue(typeof x === 'bigint' && x >= 0n && x < bound, 'Inteiro fora da faixa de 40 bits')
}

export function isPrime(x) {
  small(x)
  if (x < 2n || x % 2n === 0n) return x === 2n
  for (let d = 3n; d * d <= x; d += 2n) if (x % d === 0n) return false
  return true
}

/** Lista de fatores primos, com multiplicidades, em ordem crescente. */
export function factorSmall(x) {
  small(x)
  requireValue(x > 0n, 'Fatoração de zero')
  const factors = []
  for (let d = 2n; d * d <= x; d = d === 2n ? 3n : d + 2n) {
    while (x % d === 0n) {
      factors.push(d)
      x /= d
    }
  }
  if (x > 1n) factors.push(x)
  return factors
}

export function validateGroup(input) {
  if (validated.has(input)) return input
  const {p, g, n: declared} = input
  const preset = Object.values(presets).find(v => v.p === p && v.g === g)
  if (preset && presetCache.has(preset)) {
    requireValue(declared === undefined || declared === preset.n, 'Ordem incorreta')
    return presetCache.get(preset)
  }
  let n, factors
  if (p === presets.R.p) {
    n = presets.R.n
    requireValue(g === 2n && powMod(g, n, p) === 1n, 'Preset R inválido')
    factors = [n] // q primo estabelecido pela RFC.
  } else {
    requireValue(isPrime(p) && p >= 3n && typeof g === 'bigint' && g >= 2n && g < p, 'Grupo inválido')
    n = p - 1n
    factors = []
    for (const r of factorSmall(n)) {
      if (powMod(g, n / r, p) === 1n) n /= r
      else factors.push(r)
    }
  }
  requireValue((declared === undefined || declared === n) && (!preset || preset.n === n), 'Ordem incorreta')
  const result = Object.freeze({id: preset?.id ?? 'custom', p, g, n, factors: Object.freeze(factors)})
  validated.add(result)
  if (preset) presetCache.set(preset, result)
  return result
}

export function validatePublic(y, input, {allowIdentity = false} = {}) {
  const {p, n} = validateGroup(input)
  requireValue(typeof y === 'bigint' && y >= (allowIdentity ? 1n : 2n) && y < p && powMod(y, n, p) === 1n, 'Valor público inválido')
  return y
}

export function exponentRange(n, {min = 1n, max = n - 1n} = {}) {
  requireValue(typeof n === 'bigint' && typeof min === 'bigint' && typeof max === 'bigint' && min >= 1n && min <= max && max < n, 'Domínio do expoente inválido')
  return Object.freeze({min, max})
}

/** rng preenche o Uint8Array fornecido. Descartar candidatos excedentes evita viés. */
export function sampleExponent(n, policy, rng = bytes => crypto.getRandomValues(bytes)) {
  const {min, max} = exponentRange(n, policy)
  const span = max - min
  if (span === 0n) return min
  const bits = span.toString(2).length
  const bytes = new Uint8Array(Math.ceil(bits / 8))
  for (;;) {
    rng(bytes)
    bytes[0] &= 255 >>> (8 * bytes.length - bits)
    let candidate = 0n
    for (const byte of bytes) candidate = candidate * 256n + BigInt(byte)
    if (candidate <= span) return min + candidate
  }
}

/** Prefixo das potências distintas de g. O retorno a 1 fecha o ciclo. */
export function subgroupCycle(input, limit = 100) {
  const {p,g,n} = validateGroup(input)
  requireValue(Number.isInteger(limit) && limit >= 1 && limit <= 100, 'Limite de elementos inválido')
  const elements = []
  let value = 1n
  do {
    elements.push(value)
    value = value * g % p
  } while (value !== 1n && elements.length < limit)
  return {elements, next:value, complete:value === 1n, order:n}
}
