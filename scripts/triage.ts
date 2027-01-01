import { maxBytes, parseBatch, publicError, sample } from '../intelligence/triage'
import { once } from 'node:events'

// stdin only. One result per document, no writes to disk or network.
// In stream mode a bad line is isolated, even if larger than the buffer.
async function emit(value: unknown) {
  if (!process.stdout.write(JSON.stringify(value) + '\n')) await once(process.stdout, 'drain')
}
const args = process.argv.slice(2)
if (args.length === 1 && args[0] === '--sample') await emit(sample())
else if (args.length > 1 || (args.length === 1 && args[0] !== '--stream')) {
  await emit(publicError)
  process.exitCode = 2
} else {
  const stream = args[0] === '--stream'
  const buf = Buffer.alloc(maxBytes)
  let used = 0,
    overflow = false,
    total = 0,
    code = 0
  const finish = async () => {
    total++
    try {
      if (overflow) throw Error()
      const report = parseBatch(buf.subarray(0, used))
      await emit(report)
      code = Math.max(code, report.incomplete ? 2 : report.followUp ? 1 : 0)
    } catch {
      await emit(publicError)
      code = 2
    }
    used = 0
    overflow = false
  }
  for await (const chunk of process.stdin) {
    const b = Buffer.from(chunk)
    let start = 0
    while (start < b.length) {
      const end = stream ? b.indexOf(10, start) : -1
      const n = (end === -1 ? b.length : end) - start
      if (used + n > maxBytes) overflow = true
      if (!overflow) {
        b.copy(buf, used, start, start + n)
        used += n
      }
      if (end < 0) break
      await finish()
      start = end + 1
    }
  }
  if (used || overflow || !total) await finish()
  process.exitCode = code
}
