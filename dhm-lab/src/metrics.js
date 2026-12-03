export const counts = Object.freeze(['mul','square','inverse','compare','lookup','insert','peakEntries'])

export function metrics(timingScope) {
  return {mul:0n, square:0n, inverse:0n, compare:0n, lookup:0n, insert:0n, peakEntries:0n,
    elapsedMs:0, batchSize:1, timingScope, traceTruncated:false}
}

export function sumMetrics(phases, scope) {
  const total = metrics(scope)
  total.batchSize = phases[0].batchSize
  for (const phase of phases) {
    for (const key of counts) {
      if (key === 'peakEntries') {
        if (phase[key] > total[key]) total[key] = phase[key]
      } else total[key] += phase[key]
    }
    total.elapsedMs += phase.elapsedMs
    total.traceTruncated ||= phase.traceTruncated
  }
  return total
}
