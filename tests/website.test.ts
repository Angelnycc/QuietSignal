import { describe, expect, test } from 'bun:test'
import { examples } from '../web/cases'
import { scenarios, fixture, comparison } from '../demo/fixtures'
import { policy } from '../correlation/defaults'
import { renderWebsite } from '../demo/website'

const now = 1_800_000_000_000
const template = await Bun.file(new URL('../web/index.html', import.meta.url)).text()

describe('standalone website data boundary', () => {
  test('fills an explicit JSON slot without changing executable JavaScript', () => {
    const output = renderWebsite(template, now)
    const scripts = (html: string) =>
      [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(scripts(output)).toEqual(scripts(template))
    const data = JSON.parse(
      /<script id="demo-scenarios" type="application\/json">([\s\S]*?)<\/script>/.exec(output)![1]!
    )
    expect(Object.keys(data)).toHaveLength(22)
    expect(data.correlated.evidenceBriefs).toHaveLength(1)
    for (const privateField of ['organizationId', 'collectorId', 'eventId', 'privateFindings'])
      expect(JSON.stringify(data)).not.toContain(privateField)
    expect(output).not.toContain('href="/app"')
  })
  test('accepts attribute formatting changes and rejects missing or duplicated slots', () => {
    const reformatted = template.replace(
      'id="demo-scenarios" type="application/json"',
      "type='application/json'\n id='demo-scenarios'"
    )
    expect(renderWebsite(reformatted, now)).toContain('offline-synthetic-demo')
    expect(() => renderWebsite(template.replace('id="demo-scenarios"', 'id="wrong"'), now)).toThrow(
      'exactly one'
    )
    expect(() =>
      renderWebsite(template + '<script id="demo-scenarios">null</script>', now)
    ).toThrow('exactly one')
  })
})

test('the case walkthroughs explain the same observations and limits as the demo', () => {
  expect(examples.map(({ id }) => id)).toEqual([...scenarios])
  expect(policy).toMatchObject({
    minimumOrganizations: 3,
    minimumSequenceOrganizations: 2,
    windowMs: 30 * 60_000,
    maxSequenceSpanMs: 10 * 60_000,
  })
  for (const example of examples) {
    const { observations } = fixture(example.id, now)
    const [update, connection, launch] = example.observations
    expect(connection.length).toBeGreaterThan(0)
    for (const event of observations) {
      if ('startedAtMs' in event) {
        expect(comparison(example.id).rule).toBe(event.kind)
        expect(event.endedAtMs - event.startedAtMs).toBe(4 * 60_000)
        expect(example.headings).toHaveLength(3)
        continue
      }
      if (event.kind !== 'post-update-process-chain' && event.kind !== 'new-destination') {
        expect(example.headings).toHaveLength(3)
        expect(example.story + example.observations.join(' ') + example.reason).toContain(
          event.softwareVersion
        )
        expect(comparison(example.id).rule).toBe(event.kind)
        if (example.id === 'expired') expect((now - event.connectionAtMs) / 60_000).toBe(33)
        continue
      }
      expect(event.softwareVersion).toBe('4.2.1')
      expect(Boolean(update)).toBe(event.kind === 'post-update-process-chain')
      expect(Boolean(launch)).toBe(event.kind === 'post-update-process-chain')
      if (event.kind === 'post-update-process-chain') {
        expect(event.connectionAtMs - event.updateAtMs).toBe(60_000)
        expect(event.childProcessAtMs - event.connectionAtMs).toBe(60_000)
      }
    }
  }
})
