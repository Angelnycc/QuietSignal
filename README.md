# QuietSignal

**Investigate the first suspicious report privately. Share a limited warning when independent evidence and permissions support it.**

[Try a single company](https://quietsignal.netlify.app/tools/alert-review/#solo) · [Private brief rules](docs/private-briefs.md) · [Supplier Watch sources](docs/sources.md) · [Agent integration](docs/automation.md)

An update followed by an unexpected connection and program launch can trigger a private brief straight away. A second customer can investigate independently. Three eligible companies are needed only for the shared warning. Network examples are synthetic. Prepared records can also be evaluated privately in the browser or over local standard input.

[![Validate QuietSignal](https://github.com/Angelnycc/QuietSignal/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Angelnycc/QuietSignal/actions/workflows/ci.yml)

[Explore the interactive website](https://quietsignal.netlify.app/) · [GitHub Pages mirror](https://angelnycc.github.io/QuietSignal/) · [Architecture](docs/architecture.md) · [Security model](docs/security-model.md) · [Validation evidence](docs/validation.md)

**[Device desk](https://quietsignal.netlify.app/#devices)** · [Run locally](field/START-HERE.txt) · [Architecture and validation](field/ENGINEERING.md) · [Update desk](docs/update-desk.md)

**[Try the redesigned site locally](docs/website.md)** · Compare 11 warning types covering accounts, files, websites, cloud keys, wallets, AI tools and network activity. Trace a software inventory privately, review the CISA catalog or verify a signed example.

QuietSignal is a cybersecurity portfolio project exploring selective threat-evidence sharing across organizations. It combines a deterministic correlation/disclosure engine, an authenticated local incident workspace, signed synthetic collectors, persistent state and a Chainlink CRE confidential-workflow entry point.

**Current scope:** the website combines fictional network scenarios with a real public catalog and local dependency checks. The working persistent backend runs locally. CRE TypeScript/WASM compilation and mock-handler tests pass; native CRE execution and deployed enclave guarantees remain unvalidated. The separate Device desk is a local Mac and Windows pilot. Native acceptance on customer hardware remains open. Real cross-company sharing and production CRE verification remain disabled.

## The problem

A burst of sign-in prompts could signal an account takeover. A server that calls out every minute might be running a routine health check. Teams need a way to see whether customers of the same service are seeing the same behavior, without sending one another raw logs.

QuietSignal compares reports about the same activity in the same service. The four network and software rules also match a software version and internet domain. A brief names the service, what to check, the time range and the minimum number of companies required. A team can investigate locally before any shared brief exists.

A warning is an **investigation lead**, not proof of maliciousness. The test organizations are distinct enrolled identities under one local operator, not independently verified companies.

## Try the demo in two minutes

With Bun 1.3.11 installed, run `bun install --frozen-lockfile` and `bun run build:web`. Start `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist` and open `http://127.0.0.1:4173/`. For an offline copy, open `dist/QuietSignal.html` and choose Explore site.

1. Select **Explore a warning**, pick one of the 11 warning types and switch between the two cases. Open **Check exposure** to see where a store, hospital or wallet provider uses that service.
2. Under **Possible ransomware**, compare rapid file changes with a scheduled encryption job. Change consent or recipient access and see when sharing stops.
3. Reset the demo. Download the signed example and check the original in **Verify evidence**.
4. Try **Supplier watch** or use **Check exposure** with a trusted CycloneDX file.

The [website guide](docs/website.md) covers the scheduled public feed, optional local monitor, file limits, signature verification and data boundaries. Public deployments may be on a previous release. [Hosting details](docs/publishing.md).

## What is implemented

| Component | Behavior |
| --- | --- |
| Correlation engine | Evaluates 11 distinct [warning rules](docs/website.md) across at least three member organizations in a 30-minute window |
| Evidence release | Rechecks the threshold after consent, service or network permissions and recipient eligibility |
| Collector admission | Ed25519 request signatures, workspace/endpoint binding, persistent nonce replay checks, event-conflict rejection and idempotent fresh-nonce retries |
| Incident workspace | Persistent incidents, per-principal acknowledgement, approved JSON downloads, operator preview and participant views |
| Access and administration | Hashed access/session tokens, HttpOnly SameSite cookies, CSRF/Origin enforcement, enrollment, key binding, membership/collector/access revocation and consent controls |
| Persistence and audit | Transactional SQLite, WAL, schema checks, restart recovery and a scoped local hash-linked audit trail |
| Public website | 22 cases in 11 pairs, three sample organizations per warning, private dependency tracing, CISA refresh in Supplier watch and 11 signed examples |
| CRE entry point | Typed confidential-handler API, constrained synthetic source and redacted aggregate output; compiles to WASM |
| Quality checks | Adversarial tests, type/format checks, actual HTTP/browser flows and GitHub Actions validation |

![Authenticated local operator workspace showing a synthetic incident and approved evidence](docs/assets/workspace-desktop.png)

<details>
<summary>View the mobile participant workspace</summary>

<img src="docs/assets/workspace-mobile.png" alt="Mobile participant workspace with an approved fictional incident brief" width="330">

</details>

Screenshots use only disposable synthetic test data. The authenticated workspace shown here is a local pilot, separate from the public static website.

## Architecture

```mermaid
flowchart LR
    C[Signed synthetic collectors] --> A[Admission and replay checks]
    A --> S[(SQLite pilot state)]
    S --> R[Correlation]
    P[Membership, consent and release policy] --> R
    R --> D[Recompute permitted evidence]
    D --> U[Authenticated participant brief]
    F[Separate fictional snapshot] --> W[CRE confidential-handler entry point]
    W --> M[Minimal aggregate summary]
```

The processing pipeline is **scoped observations → authentication/validation → correlation → consent and disclosure checks → an approved brief**. One shared policy engine supports three execution modes: the public static demo, the persistent local pilot and the experimental CRE adapter. They do not require separate backend services.

The CRE workflow currently reads fictional loopback fixtures, not the pilot database, and does not deliver participant briefs. The public website embeds approved fictional outputs, synthetic inventories and a dated public CISA catalog. `correlation/policy.ts` holds shared thresholds; `app/incidents.ts` owns incident matching/delivery projection; `demo/` owns fictional scenarios and website export.

See [the architecture walkthrough](docs/architecture.md), [design decisions and tradeoffs](docs/design-decisions.md), and [API contract](docs/api.md).

## Engineering decisions worth reviewing

- **Consent changes the computation.** Filtering identities from a completed result is insufficient; nonconsenting contributions cannot silently support the brief's claimed threshold.
- **A key is not ground truth.** Signatures establish possession of a registered collector key. Event truth and independent organization enrollment need separate verification.
- **Disclosure constructs a new record.** Approved fields and fixed sequence vocabulary replace arbitrary log forwarding or unreliable secret scrubbing.
- **Authorization stays current.** List, detail, acknowledgement and download all reevaluate release permission. Already downloaded evidence cannot be recalled.
- **Failure behavior is tested.** Streaming-body revocation, concurrent runs, audit rollback, conflicting event identities and restart replay rejection have explicit tests.
- **Audit claims stay bounded.** The local hash chain detects inconsistent edits but cannot prevent its database owner from rewriting history.

The [design notes](docs/design-decisions.md) discuss limitations, alternatives and why confidential execution, source verification and ZK are different guarantees.

## Run the full local pilot

Requires **Bun 1.3.11**. The initial pilot, website and tests need no Chainlink account credentials.

```sh
git clone https://github.com/Angelnycc/QuietSignal.git
cd QuietSignal
bun install --frozen-lockfile
bun run dev
```

On the machine running the server, open `http://127.0.0.1:8787/app` and choose the generated `.quietsignal/operator-access.json` in the login file picker. This is a private local application credential, not a CRE API key. Do not paste or commit its contents. A cloud machine's localhost is not your laptop's localhost.

Start a controlled run, review/acknowledge a brief, issue a participant access file, and test how consent withdrawal and collector revocation change delivery. Built-in scenarios submit real signatures over fictional observations through the same admission endpoint used by the separate collector utility.

The [local pilot guide](docs/local-pilot.md) covers collector registration/submission, roles, revocation, backup/recovery, resource limits and browser checks. The backend stays loopback-only and stores local data in plaintext SQLite; remote production operation needs additional controls.

## Validate the implementation

```sh
bun test
bun run typecheck
bun run format:check
bunx --no-install cre-setup
bun run build
bun run build:web
bun run check:web
bun run check:pilot
```

See the validation record for the separate workflow build and pilot checks. Regression cases cover concurrent revocation, stable incident identity under display-label collisions, duplicate collector enrollment, independent evidence expiry, bounded rejection auditing and static export without rewriting JavaScript. Browser suites cover all 22 scenarios, JSON export, keyboard interactions, five viewport widths, signed pilot flows, participant isolation, consent, revocation, audit and sign-out, including failed sign-out and stale session responses. Tests use generated disposable credentials; development access files are never read by browser checks.

Browser suites require Python Playwright and Chromium. See [CONTRIBUTING.md](CONTRIBUTING.md) for an isolated setup and the CI badge above for current remote results. Native CRE simulation is a separate, currently unvalidated check requiring supported authentication; [the validation record](docs/validation.md) distinguishes every level.

## Technology

| Area | Choice |
| --- | --- |
| Application/runtime | TypeScript 5.9.3 and Bun 1.3.11 |
| Validation and storage | Zod 3.25.76 and Bun SQLite |
| Collector authentication | Ed25519, SHA-256, request-context binding and persistent nonces |
| UI | Responsive HTML/CSS, bundled TypeScript for the static site and vanilla JavaScript for the pilot. Dynamic values use DOM text APIs |
| Workflow | Chainlink CRE SDK 1.18.0; official confidential-handler entry point; WASM build |
| Verification/delivery | Bun tests, Python Playwright 1.62.0, Chromium, GitHub Actions and GitHub Pages |

## Next milestones

1. Add independently managed enrollment and one narrowly scoped authenticated evidence connector.
2. Connect authorized snapshots and recipient-specific release decisions to confidential CRE execution; keep plaintext member briefs out of ordinary DON logs/public reports.
3. Validate native CRE simulation, then separately validate deployed confidential execution and its threat model.
4. Add managed identity/key lifecycle, TLS, retention/encryption, inference controls and an external review before remote multi-organization use.
5. Evaluate ACE, CCIP or a supported DECO/ZK integration only against a concrete access, delivery or source-verification requirement.

These are planned integrations, not capabilities supplied automatically by the current CRE dependency.

## Documentation and project scope

[Architecture](docs/architecture.md) · [Design decisions](docs/design-decisions.md) · [Evidence policy](docs/evidence-sharing.md) · [Security model](docs/security-model.md) · [API](docs/api.md) · [Local operation](docs/local-pilot.md) · [Validation](docs/validation.md) · [Contributing](CONTRIBUTING.md) · [Security reporting](SECURITY.md)

Built as an independent cybersecurity portfolio/research project by [Angelnycc](https://github.com/Angelnycc). The official CRE TypeScript template and [Chainlink CRE skill](https://github.com/smartcontractkit/chainlink-agent-skills/tree/main/chainlink-cre-skill) informed the workflow setup. The implementation and documentation distinguish the working prototype from production security guarantees; it is not represented as an audited or deployed Chainlink security product.
