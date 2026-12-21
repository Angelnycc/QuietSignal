# QuietSignal field kit

## Scope and trust

Treat the computer, its clock, operating system tools, browser, terminal and signed-in operator as trusted. An attacker controlling any of them can defeat self-reporting. Use one authorized operator on one device at a time. Each workspace is a separate local file. An IT provider can switch between them with Lock. There is no cloud directory, hosted staff access, physical device enrollment, central key recovery or independent validation of a device’s identity. Checking a customer's workspace on a technician’s computer measures the technician’s computer.

Go reads a short allowlist. Its browser interface is TypeScript compiled to an embedded page. The local process uses a random IPv4 loopback port, explicit Host and Origin checks for data operations, an unguessable fragment supplied to the local page, an independent session token, request limits and no shared web cookies. No customer records are written to browser storage. The process serves HTTP only on the computer itself. Do not forward the port. Lock invalidates the session and stops the scheduler. The timer checks approximately every 10 seconds while running. A workspace locks after 30 minutes without an interactive action, with an eight-hour upper limit. Foreground polling does not extend it. Sleep, long checks or a paused browser can delay updates. Check times before acting. There are no unattended alerts, background installs, firewall changes or uploads to the pilot service.

## Local data

The device stores one current sample, approved minimum versions, the last accepted public catalog, the workspace signing seed and up to 64 change entries. It also records when a signed file was created. No usernames, device identifiers, running process lists, web history, update descriptions or browser paths are needed in the record. Browser versions and times are sensitive. The clear filename contains the alias. The folder is QuietSignal/local-v1 within the operating system user configuration directory. On Mac this is normally ~/Library/Application Support. On Windows it is normally %APPDATA%, which can roam. Check organizational sync and backup settings before use.

Each file uses a fresh 16-byte salt, PBKDF2-HMAC-SHA-256 with 600,000 iterations, AES-256-GCM with a random nonce and authenticated alias binding. Writes use a temporary file and check for an intervening change. Run only one writer. Existing vaults require the original passphrase. Use an independent, strong password-manager-generated passphrase for each. Keep local accounts and backups protected. Exiting or expiring an answer does not erase vaults, terminal output, downloads, copies, RAM or backups. To retire a pilot, lock and exit, identify the correct qs-ALIAS.vault file, then follow the customer’s approved retention process for it and every exported copy. Keep a separate recovery plan. Files can be rolled back by a local administrator. Production requires tested recovery, rotation, revocation, key custody and audit controls.

## How the ontology works

The model is a small typed graph rebuilt inside the open workspace. The six original objects are joined by Device, Supplier and Advisory so the thing measured, its software, its provider and a public notice have distinct meanings. All 11 allowed edge types are enforced by device/graph.go. Run go run . model in device to print the rules without reading a device or unlocking a customer. The same machine-readable rules are in relations.json.

| Question | Traversal or rule |
| --- | --- |
| Who owns this check? | TenantContext OWNS Device and SETS ConsentPolicy. The workspace is the scope of every node. |
| What does the device use? | Device USES Dependency. Dependency PROVIDED_BY Supplier. An observed browser DEPENDS_ON Chromium. |
| Why this warning? | Dependency REVIEW_FOR Advisory. One advisory identifier retains multiple paths. The supported product aliases are explicit. No text similarity or inferred compromise. |
| What did we measure? | Observation OBSERVED_ON Device, MEASURES Control and is BOUND_BY ConsentPolicy. A control here is a local check, never an automatic compliance decision. |
| What can leave? | ConsentPolicy ALLOWS EvidenceBrief only on an explicit one-result signing request. The brief CITES one known observation. Missing readings and partial browser coverage cannot be signed. |

Use one new rule at a time. Add the exact product alias, coverage limits and a fixture that should match alongside a similar one that must stay unmatched. Update the rule identifier and both verifiers for changes in disclosure semantics. Keep the previous verifier available through the previous expiry window. The schema is internal. It makes no OCSF, STIX, OSCAL or regulatory certification claim.

## Read-only checks and unknowns

- Mac reads FileVault, the application firewall and the cached software update list. Unknown output, localization, timeouts and missing tools remain inconclusive. Windows reads system-drive BitLocker, active firewall profiles and the offline Windows Update search for visible, uninstalled software. A cached list can be incomplete or old. Optional updates also count. The desk does not promise that all security fixes are installed.
- Only standard stable Chrome and Edge locations are checked. Other accounts, custom paths, running versions and portable browsers may differ. Any readable version below the approved threshold deserves review. An unreadable copy cannot produce a positive signed result. The operating-system match is by family, without build-specific vulnerability assessment.
- Compare with system settings and both browsers' About screens on authorized Intel and Arm Macs and x64 and Arm Windows PCs. Record OS build, architecture, available permissions, expected and actual states, operator and time in the customer's own system. Repeat for absent apps, partial reads, offline updates, sleep, resume, changed requirements and a known approved update. Use test fixtures for disabled protections. Do not disable real safeguards for testing. Stop on any false positive assurance or customer crossover.
- The limited inventory is intentional. Expand to additional products only with a documented detection contract, affected version source, platform fixtures and vendor review.

## Evidence and sharing

The signed object contains Purpose, Control, Result, Challenge, Minimum, Observed, Issued and Expires. The minimum is empty for a non-browser question. Ed25519 signs those exact JSON bytes. The file includes the encoded message and signature. Verify with a separately pinned 32-byte public key in lowercase hex. The request code is 16 random bytes written as 32 lowercase hex characters. A reviewer can run go run . challenge and go run . verify FILE PIN CHALLENGE in device. The offline HTML file also verifies a result in a browser supporting Ed25519. Check the exact question and minimum the reviewer intended. The file itself does not authenticate a person or device. Repeated use of a key is linkable. The verifier uses the local clock and rejects readings aged 15 minutes or more. The browser remembers accepted request codes for that page session. The command-line verifier is stateless. Keep a separate record of consumed requests across sessions. Use an encrypted private delivery channel. Exporting a file does not encrypt the file.

There is no member upload or release endpoint. The Network tab is illustrative. The drill runs a fixed exercise with synthetic keys. The same fictional service, audience, policy epoch and issue must agree. Three eligible organizations in a sliding 30-minute window and at least two reporting the full sequence allow a brief in the exercise. The rule rechecks permissions and counts each organization once. It cannot prove independent corporate ownership or guarantee anonymity. Before real sharing, require independently verified membership, recipient-bound encryption, durable replay and withdrawal records, query limits, testing for inference from small groups and overlapping reports, and external review. Do not switch on sharing based on these tests.

## Public source and Chainlink checks

The bundled December 18 edition contains 1,861 entries. The local refresh only fetches the full public CISA repository file over HTTPS. A fetch discloses connection metadata to the host. A declined, malformed, older, conflicting, truncated or expired refresh leaves the previous copy visible with an explanation. An intentional catalog removal requires manual review. A public copy older than seven days is flagged, even if the publisher has simply been quiet. This is a pilot freshness policy. The publication date and refresh time have separate meanings.

- CISA source https://github.com/cisagov/kev-data
- QuietSignal projection https://quietsignal.netlify.app/.netlify/functions/kev-catalog
- Public record reference https://nvd.nist.gov/
- CRE documentation https://docs.chain.link/cre

The two Go modules carry byte-identical copies of catalog/catalog.go to keep the isolated workflow build independent. The verification script checks equality. The normalized fields are catalog version, release time and rows sorted by advisory identifier, each with identifier, vendor, product and date added. The SHA-256 fingerprint covers this projection. The website workflow compares the two preapproved public pages with their separate fingerprints every five minutes if deployed. Recheck the fingerprints independently after an approved website change.

The supplier workflow specifies hourly triggers. It requests exact agreement for each copy, compares them, checks publication time and asks CRE to generate a report over the SHA-256 digest of a statement containing purpose, public catalog summary, check time and an expiry capped at two hours and the freshness cutoff. It returns the raw report bytes and statement digest for inspection. The raw bytes alone are not an independent signature bundle. The SDK's testing signer is simulated. A trusted production signer configuration, independent signature verification, expiry and replay checks, approval and a delivery integration are still required. Nothing here writes to a blockchain. The public endpoints share an upstream source. Agreement is a consistency check. Device proofs remain separate.

Use the signed-in Mac for the commands in START-HERE.txt. The supplier workflow currently expects a compressed public feed below 250,000 bytes per response. A growing catalog or an uncompressed response can exceed the limit and block reporting. Plan a bounded, versioned public manifest and independently checked partitions before production. The Sepolia connection is present for CLI compatibility. No private key is needed for these read-only simulations.

## Rebuild and integration

The kit runs from source without patching a checkout. For the complete site use https://github.com/Angelnycc/QuietSignal. Review the release assets and the public sample key before updating any saved website fingerprints.

    bun install --frozen-lockfile
    bun run field/build.ts
    bun test
    bun run typecheck
    bun run format:check
    bun run build:web
    bun run check:web
    bun run check:pilot
    python3 scripts/check-review.py
    python3 field/check.py

The TypeScript build uses the original repository's pinned Bun and bundled font packages. Rebuilding changes the example timestamps. Browser tests require Python Playwright and Chromium. The integration check uses a disposable profile and disposable signed fixture. Type-check field separately with the repository compiler using --strict --target esnext --lib esnext,dom,dom.iterable --module esnext --moduleResolution bundler --types bun --skipLibCheck --noEmit field/*.ts.

From device run go test -count=1 ./..., go vet ./... and go test -race ./... on a supported build host. For a real public refresh run go test -tags live -run TestPublicRefresh -count=1 -v . with permission to contact GitHub. In cre-go run go mod verify, go test ./..., go vet ./... and optionally go test -count=1 -tags live -run TestLive -v ./... to contact the two pages and the public feeds using the test runtime.

Linux verification covered the existing 188 tests, type checks, formatting, the site and local pilot, the Update desk, the separate console in Chromium, Go tests and race checks, cross-compilation for four targets, both workflow builds and live public fetches through test adapters. Native operating system validation, signed installers, authenticated supplier simulation, production identity and real cross-organization release remain open. No CRE credentials, personal data files or private keys belong in this archive.

## Updating the public download

The website and static mirror use the same reviewed release. Netlify rewrites some links and adds its toolbar script after the build. The site policy blocks that extra script. Keep a separate reference fingerprint per host. Review the public HTML differences and sample signatures before approving new fingerprints. Do not automatically trust a changed page.

For a new edition, regenerate release/sample.json with the current time in milliseconds as at and demoData(at).proof from demo/website.ts as proof. Never store the signing key. After running the field build, copy the offline console from dist to release. Build the website. Run python3 field/pack.py, build the website again to copy the package, and test the ZIP in a fresh directory. Do not include local access files. Compare the approved pages with both deployed copies and repeat packaging after any reviewed reference updates.
