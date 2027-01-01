import { expect, test } from 'bun:test'
import { generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { IncidentService } from '../app/incidents'
import { PilotApi } from '../app/api'
import { PilotStore } from '../app/store'
import { randomToken, signObservation } from '../app/security'
import { privateBriefs } from '../correlation/private'
import { disclosurePolicy, policy } from '../correlation/defaults'
import { correlate } from '../correlation/model'
import { fixture, pairs } from '../demo/fixtures'

const now = 1_800_000_000_000
const alpha = 'demo-alpha'

for (const [scenario, comparison] of pairs) {
  test('one reporter creates a private ' + scenario + ' brief without sharing', () => {
    const sample = fixture(scenario, now)
    sample.observations = sample.observations.slice(0, 1)
    sample.members[0]!.shareEvidenceWithConsortium = false
    const briefs = privateBriefs(sample.observations, alpha, now)
    expect(briefs).toHaveLength(1)
    expect(briefs[0]).toMatchObject({
      scope: 'private',
      status: 'investigate',
      eventCount: 1,
      historical: false,
    })
    expect(briefs[0]!.check.length).toBeGreaterThan(20)
    expect(JSON.stringify(briefs)).not.toContain(alpha)
    expect(correlate(sample, policy, now).privateFindings).toEqual([])
    if ('startedAtMs' in sample.observations[0]!) {
      const approved = fixture(comparison, now).observations[0]
      expect(privateBriefs([approved], alpha, now)).toEqual([])
      const unknown = sample.observations.map((o) =>
        Object.fromEntries(
          Object.entries(o).map(([k, v]) => [k, k.endsWith('Approval') ? 'unknown' : v])
        )
      )
      expect(privateBriefs(unknown, alpha, now)[0]?.status).toBe('verify-approval')
    }
  })
}

test('only a full activity match justifies investigation', () => {
  const input = fixture('benign-overlap', now).observations[0]!
  expect(privateBriefs([input], alpha, now)[0]?.status).toBe('review-connection')
  const short = { ...fixture('file-encryption', now).observations[0], encryptedFileCount: 12 }
  expect(privateBriefs([short], alpha, now)[0]?.status).toBe('review-partial')
  const zero = { ...short, encryptedFileCount: 0, folderCount: 0 }
  expect(privateBriefs([zero], alpha, now)).toEqual([])
  expect(() => privateBriefs([{ ...short, folderCount: 13 }], alpha, now)).toThrow()
  const mixed = { ...fixture('domain-change', now).observations[0], hostApproval: 'approved' }
  expect(privateBriefs([mixed], alpha, now)[0]?.status).toBe('verify-approval')
})

test('deduplicate retries, group repeated events and isolate history from current findings', () => {
  const burst = fixture('duplicate-reports', now).observations
  const current = burst[0]!
  const prior = fixture('expired', now).observations[0]!
  const result = privateBriefs([current, ...burst, prior], alpha, now)
  expect(result).toHaveLength(2)
  expect(result[0]).toMatchObject({ eventCount: 50, historical: false })
  expect(result[1]).toMatchObject({ eventCount: 1, historical: true })
})

test('history starts exactly 30 minutes after the first event in the update sequence', () => {
  const event = fixture('correlated', now).observations[0]!
  if (event.kind !== 'post-update-process-chain') throw new Error('Expected update sequence')
  const boundary = event.updateAtMs + policy.windowMs
  expect(privateBriefs([event], alpha, boundary - 1)[0]?.historical).toBe(false)
  expect(privateBriefs([event], alpha, boundary)[0]?.historical).toBe(true)
})

test('reject invalid scope, fields, timing, indicators and event conflicts', () => {
  const sample = fixture('correlated', now).observations
  const first = sample[0]!
  expect(() => privateBriefs(sample, alpha, now)).toThrow()
  expect(() => privateBriefs([first, { ...first, softwareVersion: '9' }], alpha, now)).toThrow()
  for (const override of [
    { token: 'unwanted' },
    { destination: 'bad/url' },
    { childProcessAtMs: now + 1 },
    { connectionAtMs: now },
  ])
    expect(() => privateBriefs([{ ...first, ...override }], alpha, now)).toThrow()
  expect(() => privateBriefs(Array(1001).fill(first), alpha, now)).toThrow()
  expect(() => privateBriefs([], alpha, NaN)).toThrow()
})

test('only the reporting participant can read their own private feed after signed admission', async () => {
  const origin = 'http://127.0.0.1:8798'
  const store = new PilotStore(':memory:')
  const bootstrapToken = randomToken()
  let clock = now
  const seeds = ['alpha', 'bravo', 'charlie'].map((suffix) => {
    const pair = generateKeyPairSync('ed25519')
    return {
      id: 'collector-' + suffix,
      organizationId: 'demo-' + suffix,
      privateKey: pair.privateKey,
      publicKey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    }
  })
  try {
    const api = new PilotApi(store, { origin, bootstrapToken, seeds, now: () => clock })
    type Session = { cookie: string; csrf: string }
    function call(path: string, auth?: Session, value?: unknown, method = value ? 'POST' : 'GET') {
      return api.fetch(
        new Request(origin + '/api/pilot/' + path, {
          method,
          headers: {
            Origin: origin,
            'Content-Type': 'application/json',
            Cookie: auth?.cookie ?? '',
            'X-QS-CSRF': auth?.csrf ?? '',
          },
          body: JSON.stringify(value),
        })
      )
    }
    async function login(accessToken: string): Promise<Session> {
      const response = await call('login', undefined, { accessToken })
      const { csrf } = (await response.json()) as { csrf: string }
      return { csrf, cookie: response.headers.get('set-cookie')!.split(';')[0]! }
    }
    function submit(observation: unknown) {
      const seed = seeds[0]!
      const body = JSON.stringify({
        schemaVersion: 'quietsignal-pilot/v1',
        synthetic: true,
        runId: store.meta('active_run'),
        observation,
      })
      const headers = signObservation(
        {
          workspaceId: store.workspaceId,
          collectorId: seed.id,
          timestamp: String(clock),
          nonce: randomToken(),
        },
        body,
        seed.privateKey
      )
      return api.fetch(
        new Request(origin + '/api/pilot/observations', { method: 'POST', headers, body })
      )
    }
    const owner = await login(bootstrapToken)
    async function join(id: string) {
      const response = await call('members/' + id + '/access', owner, {})
      const { accessToken } = (await response.json()) as { accessToken: string }
      return login(accessToken)
    }
    const a = await join(alpha)
    const b = await join('demo-bravo')
    const endpoint = 'private-briefs'
    expect((await call(endpoint)).status).toBe(401)
    expect((await call(endpoint, owner)).status).toBe(403)
    expect((await call(endpoint, { cookie: a.cookie, csrf: b.csrf })).status).toBe(403)
    expect((await call(endpoint + '?organizationId=demo-alpha', b)).status).toBe(405)
    expect((await call(endpoint, a, {})).status).toBe(405)
    expect((await call('consent', a, { shareEvidence: false })).status).toBe(200)
    const scenario = { scenario: 'correlated', singleReporter: true, resetTestMembership: false }
    expect(await (await call('simulate', owner, scenario)).json()).toMatchObject({ accepted: 1 })
    const received = await call(endpoint, a)
    expect(received.headers.get('Cache-Control')).toBe('no-store')
    const data = await received.json()
    expect(data).toMatchObject({
      scope: 'private',
      synthetic: true,
      observations: 1,
      briefs: [{ kind: 'post-update-process-chain', status: 'investigate' }],
    })
    for (const hidden of ['collector-alpha', 'eventId', alpha, 'organizationId'])
      expect(JSON.stringify(data)).not.toContain(hidden)
    expect(await (await call(endpoint, b)).json()).toMatchObject({ observations: 0, briefs: [] })
    for (const viewer of [a, b, owner])
      expect(await (await call('incidents', viewer)).json()).toMatchObject({ incidents: [] })
    for (const [encryptedFileCount, folderCount] of [
      [2, 3],
      [2, 0],
      [0, 2],
    ]) {
      const invalid = {
        ...fixture('file-encryption', clock).observations[0]!,
        encryptedFileCount,
        folderCount,
      }
      expect((await submit(invalid)).status).toBe(422)
    }
    // Opted-out reports remain private even after opting in. Two other
    // organizations are insufficient to persist a shared finding.
    await call('simulate', owner, { ...scenario, singleReporter: false })
    const count = () => store.db.query('SELECT count(*) n FROM incidents').get()
    expect(count()).toEqual({ n: 0 })
    expect(store.snapshot(clock).observations).toHaveLength(2)
    expect((await call('consent', a, { shareEvidence: true })).status).toBe(200)
    const prior = store.db
      .query('SELECT payload FROM observations WHERE organization_id=? AND run_id=?')
      .get(alpha, store.meta('active_run')) as { payload: string }
    expect(await (await submit(JSON.parse(prior.payload))).json()).toEqual({ status: 'duplicate' })
    expect(store.snapshot(clock).observations).toHaveLength(2)
    expect(count()).toEqual({ n: 0 })
    expect(await (await call(endpoint, a)).json()).toMatchObject({ observations: 1 })
    // Fresh matching reports received after opt-in can support a shared lead.
    await call('simulate', owner, { ...scenario, singleReporter: false })
    expect(count()).toEqual({ n: 1 })
    expect(store.snapshot(clock).observations).toHaveLength(3)
    expect((await call('consent', a, { shareEvidence: false })).status).toBe(200)
    expect(store.snapshot(clock).observations).toHaveLength(2)
    expect(await (await call(endpoint, a)).json()).toMatchObject({ observations: 1 })
    clock += policy.windowMs
    expect(await (await call(endpoint, a)).json()).toMatchObject({ briefs: [{ historical: true }] })
    const revoked = await call('collectors/collector-alpha', owner, { active: false }, 'PATCH')
    expect(revoked.status).toBe(200)
    expect(await (await call(endpoint, a)).json()).toMatchObject({ excluded: 1, briefs: [] })
    await call('members/demo-alpha/revoke-access', owner, {})
    expect((await call(endpoint, a)).status).toBe(401)
  } finally {
    store.close()
  }
})

test('upgrade preserves legacy reports privately and never infers admission consent', () => {
  const folder = mkdtempSync(join(tmpdir(), 'qs-migrate-'))
  const path = join(folder, 'example.sqlite')
  const legacy = new PilotStore(path)
  try {
    const events = fixture('correlated', now).observations
    const first = events[0]!
    const tuple = [first.supplierId, first.softwareVersion, first.destination]
    const participant = {
      organization_id: alpha,
      role: 'participant' as const,
      csrf: 'dummy',
      id_hash: 'dummy',
      key_id: 'dummy',
      expires_at: now + 10_000,
    }
    legacy.db.exec('DROP TABLE shareable_observations; PRAGMA user_version=1')
    legacy.db.query('INSERT INTO runs VALUES (?,?,?)').run('run', 'correlated', now)
    legacy.setMeta('active_run', 'run')
    legacy.setMeta('disclosure', JSON.stringify(disclosurePolicy))
    for (const event of events) {
      const member = event.organizationId
      legacy.db
        .query('INSERT INTO organizations VALUES (?,?,?,?,?,?)')
        .run(member, member, 1, 1, 0, now + 10_000)
      legacy.db
        .query('INSERT INTO collectors VALUES (?,?,?,?,?)')
        .run(event.collectorId, member, 'dummy-' + member, 1, now)
      legacy.db
        .query('INSERT INTO observations VALUES (?,?,?,?,?,?,?)')
        .run(event.collectorId, event.eventId, 'run', member, JSON.stringify(event), 'dummy', now)
    }
    // Older collectors could submit impossible count combinations.
    const invalid = {
      ...fixture('file-encryption', now).observations[0]!,
      eventId: 'invalid',
      encryptedFileCount: 1,
      folderCount: 2,
    }
    legacy.db
      .query('INSERT INTO observations VALUES (?,?,?,?,?,?,?)')
      .run(
        invalid.collectorId,
        invalid.eventId,
        'run',
        alpha,
        JSON.stringify(invalid),
        'dummy',
        now
      )
    const old = legacy.incident('run', tuple, now)
    legacy.db.query('INSERT INTO reviews VALUES (?,?,?)').run(old.id, 'member:' + alpha, now)
    legacy.close()
    const migrated = new PilotStore(path)
    try {
      const service = new IncidentService(migrated)
      expect(migrated.db.query('PRAGMA user_version').get()).toEqual({ user_version: 2 })
      expect(migrated.workspaceId).toBe(legacy.workspaceId)
      expect(service.disclosure()).toEqual(disclosurePolicy)
      expect(migrated.snapshot(now).observations).toEqual([])
      expect(service.own(participant, now)).toMatchObject({
        observations: 1,
        excluded: 1,
        briefs: [{ status: 'investigate', eventCount: 1 }],
      })
      expect(service.visible(participant, now)).toEqual([])
      expect(migrated.db.query('SELECT incident_id FROM reviews').get()).toEqual({
        incident_id: old.id,
      })
      // Even an identical new finding in the same run needs a new review.
      for (const event of events) {
        const fresh = { ...event, eventId: 'fresh-' + event.eventId }
        migrated.db
          .query('INSERT INTO observations VALUES (?,?,?,?,?,?,?)')
          .run(
            fresh.collectorId,
            fresh.eventId,
            'run',
            fresh.organizationId,
            JSON.stringify(fresh),
            'fresh',
            now + 1
          )
        migrated.db
          .query('INSERT INTO shareable_observations VALUES (?,?)')
          .run(fresh.collectorId, fresh.eventId)
      }
      service.refresh(now + 1)
      const released = service.visible(participant, now + 1)
      expect(released).toHaveLength(1)
      expect(released[0]?.id).not.toBe(old.id)
      expect(released[0]).toMatchObject({ reviewStatus: 'new', firstRecognizedAtMs: now + 1 })
    } finally {
      migrated.close()
    }
    const restarted = new PilotStore(path)
    try {
      expect(restarted.snapshot(now + 2).observations).toHaveLength(3)
      expect(new IncidentService(restarted).visible(participant, now + 2)).toMatchObject([
        { reviewStatus: 'new', firstRecognizedAtMs: now + 1 },
      ])
    } finally {
      restarted.close()
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
