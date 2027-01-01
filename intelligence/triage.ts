import { z } from 'zod'
import { observationSchema } from '../correlation/model'
import { privateBriefs } from '../correlation/private'
import { compare, valid, day } from './review'

// Inputs are local, single-customer observations, never prompts, credentials or commands.
// No names, payout instructions, raw messages, or URLs accepted in the agent action format.
const at = z.number().int().nonnegative().max(8640000000000000)
const alias = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
const status = z.enum(['yes', 'no', 'unknown'])
const version = z.string().regex(/^(0|[1-9][0-9]{0,5})(\.(0|[1-9][0-9]{0,5})){3}$/)
const action = z
  .object({
    kind: z.literal('agent-action'),
    action: z.enum(['external-send', 'payment', 'grant-access', 'read-secrets', 'invoke-tool']),
    atMs: at,
    stage: z.enum(['proposed', 'executed']),
    delegated: status,
    withinScope: status,
    approval: status,
  })
  .strict()
const check = z
  .object({
    kind: z.literal('browser-check'),
    browser: z.enum(['chrome', 'edge']),
    minimum: version,
    installed: version.nullable(),
    checkedAtMs: at.nullable(),
  })
  .strict()
// Tenant and collector context are bound locally, never accepted from the document.
const observations = observationSchema.options.map((schema: z.AnyZodObject) =>
  schema
    .omit({ organizationId: true, collectorId: true, eventId: true, supplierId: true })
    .extend({ supplierId: alias })
)
export const inputs = [...observations, action, check]
const allowed = new Map<string, z.ZodTypeAny>(inputs.map((s) => [s.shape.kind.value, s]))
export const format = 'quietsignal.triage.v1'
export const maxBytes = 256 * 1024
const envelope = z
  .object({ format: z.literal(format), items: z.array(z.unknown()).min(1).max(250) })
  .strict()
type Decision =
  | 'investigate'
  | 'verify-approval'
  | 'review-connection'
  | 'review-partial'
  | 'no-match'
  | 'check-required'
  | 'update-required'
  | 'meets-minimum'
  | 'hold'
  | 'invalid'
  | 'recorded'
type Result = {
  row: number
  decision: Decision
  reason: string
  check: string
  historical: boolean
}
const past = (t: number, now: number) => now - t >= 1800000
function assess(item: unknown, row: number, now: number): Result {
  const kind = (item as { kind?: unknown } | null)?.kind
  if (typeof kind !== 'string' || !allowed.has(kind)) throw Error()
  const parsed = allowed.get(kind)!.parse(item)
  const result = (decision: Decision, reason: string, check: string, historical = false) => ({
    row,
    decision,
    reason,
    check,
    historical,
  })
  if (kind === 'agent-action') {
    const a = action.parse(parsed)
    if (a.atMs > now) throw Error()
    const historic = past(a.atMs, now)
    const problem =
      a.delegated !== 'yes'
        ? 'Delegation missing or unclear'
        : a.withinScope !== 'yes'
          ? 'Scope failed or unclear'
          : a.approval !== 'yes'
            ? 'Approval missing or unclear'
            : historic
              ? 'Decision context expired'
              : ''
    if (problem)
      return result(
        a.stage === 'executed' ? 'investigate' : 'hold',
        a.action + ' · ' + problem,
        a.stage === 'executed'
          ? 'Notify the owner, preserve the audit trail and check impact now.'
          : 'Pause for human review of identity, scope, target and limits.',
        historic
      )
    return result(
      'recorded',
      a.action + ' · Reported checks satisfied',
      'Verify independently with the policy owner. This result cannot authorize execution.'
    )
  }
  if (kind === 'browser-check') {
    const b = check.parse(parsed)
    if (b.checkedAtMs !== null && b.checkedAtMs > now) throw Error()
    const stale = b.checkedAtMs !== null && now - b.checkedAtMs >= day * 1000
    if (!b.installed || b.checkedAtMs === null || stale || !valid(b.installed))
      return result(
        'check-required',
        b.browser + ' · Reading missing or expired',
        'Obtain a fresh reading. Keep the device on the follow-up list.',
        stale
      )
    return compare(b.installed, b.minimum) === 'meets'
      ? result(
          'meets-minimum',
          b.browser + ' · Version meets minimum',
          'Only the supplied version was assessed.'
        )
      : result(
          'update-required',
          b.browser + ' · Below minimum',
          'Update, restart and recheck this browser.'
        )
  }
  const brief = privateBriefs(
    [{ ...parsed, organizationId: 'local', collectorId: 'offline', eventId: String(row) }],
    'local',
    now
  )[0]
  return brief
    ? result(
        brief.status,
        brief.title,
        brief.check.replace(/this (new )?address/g, 'the address in the selected row'),
        brief.historical
      )
    : result(
        'no-match',
        'No rule matched',
        'An approved or below-threshold observation cannot establish safety.'
      )
}
export function triage(value: unknown, now = Date.now()) {
  const { items } = envelope.parse(value)
  const results = items.map((item, i): Result => {
    try {
      return assess(item, i + 1, now)
    } catch {
      return {
        row: i + 1,
        decision: 'invalid',
        reason: 'Incomplete or invalid input',
        check: 'Correct this row and retry. Its risk is unknown.',
        historical: false,
      }
    }
  })
  return {
    format: 'quietsignal.results.v1',
    scope: 'private',
    asOfMs: now,
    authorization: false,
    shared: false,
    incomplete: results.some((r) => r.decision === 'invalid'),
    followUp: results.filter((r) => !['no-match', 'meets-minimum', 'recorded'].includes(r.decision))
      .length,
    results,
  }
}
export const publicError = {
  format: 'quietsignal.error.v1',
  error: 'invalid-input',
  check: 'Submit one v1 document of up to 250 items and 256 KiB. No decision was made.',
}
export function parseBatch(bytes: Uint8Array) {
  if (bytes.length > maxBytes) throw Error()
  return triage(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
}
export function sample(now = Date.now()) {
  return {
    format,
    items: [
      {
        kind: 'post-update-process-chain',
        supplierId: 'maintenance',
        softwareVersion: '4.2.1',
        destination: 'relay.supplier-incident.example',
        updateAtMs: now - 180000,
        connectionAtMs: now - 120000,
        childProcessAtMs: now - 60000,
      },
      {
        kind: 'agent-action',
        action: 'payment',
        atMs: now - 20000,
        stage: 'proposed',
        delegated: 'yes',
        withinScope: 'unknown',
        approval: 'no',
      },
      {
        kind: 'browser-check',
        browser: 'chrome',
        minimum: '150.0.8100.42',
        installed: '150.0.8100.40',
        checkedAtMs: now - 30000,
      },
    ],
  }
}
