# From a supplier warning to a local check

Run `bun install --frozen-lockfile` with Bun 1.3.11, then `bun run build:web`. Open `dist/index.html` in a current browser. You can also start `bun run dev` and open the loopback home page. The pilot workspace at `/app` remains a separate authenticated application.

## Try it in a minute

1. Open **Explore a warning**. Three fictional members reported the same destination. Two or more also reported an unusual sequence.
2. Choose **Trace it**. Switch between an online store, a hospital and a digital wallet. Each team gets the same warning, but has a different application to investigate.
3. Select **Try another version**. Check a version absent from the sample. A missing match never establishes safety.
4. Return to the warning. Disable contributor consent, or try fifty reports from a single source. Both suppress the fictional download.
5. Reset the demo. Download the signed example, then choose **Check this brief**. Choose **Check original** and **Test edited copy** to compare the outcomes. The second check changes version 4.2.1 to 4.2.2 in a separate in-memory example. You can also verify your own original download.

## Where the cases come from

Each case links to a public incident review or a documented operating practice. The companies, their software and the numbers in the exercise are fictional. The comparison is there to explain the decision. QuietSignal did not participate in the incidents.

- **A suspicious update** explores shared supplier risk using the SolarWinds incident as context.
- **50 alerts at one store** explores how one rollout can affect many devices. The accompanying source covers the CrowdStrike outage.
- **A new cloud address** illustrates why comparing addresses alone can cause false alarms.
- **Reports arrive late** shows why event time matters when a disconnected system sends buffered reports.
- **A partner leaves** shows how loss of membership affects the number of qualifying companies.

## What runs where

```mermaid
flowchart TD
  A["Fictional signed reports in the pilot"] --> B["Check origin, time and membership"]
  B --> C{"Matching pattern and permission?"}
  C -->|No| D["Withhold brief"]
  C -->|Yes| E["Approved participant brief"]
  F["Separate fictional website scenarios"] --> G["Same matching and release rules"]
  G --> H["Signed website example"]
  H --> I["Verify with a trusted public key"]
  H --> J["Trace the sample version"]
  K["Inventory selected in the browser"] --> L["Trace a selected component"]
  J --> M["Inspect the application path"]
  L --> M
  N["Public catalog monitor"] --> O["Dated catalog in the next build"]
  O --> P["Compare declared vulnerability IDs"]
  K --> P
  M --> Q["Review deployment and supplier advice"]
  P --> Q
```

### A real public source

Supplier watch uses CISA's [Known Exploited Vulnerabilities catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog). The committed snapshot is a four-field projection of the [December 18, 2026 mirror](https://github.com/cisagov/kev-data/blob/b1ef00331a9d0310564b42d15796615e02b73a28/known_exploited_vulnerabilities.json). It includes the CVE identifier, supplier, product and addition date. The date above the results always identifies the embedded edition.

```sh
bun run refresh:public
bun run build:web
bun run monitor:public
```

The last command repeats the public fetch every hour until stopped. Run a single writer. Optional arguments filter the output by exact vendor name, ignoring case, for example `bun run monitor:public Microsoft Cisco`. The watchlist in the browser lasts for that tab. It never becomes a server subscription.

Only the fixed CISA mirror is contacted by the monitor. It rejects redirects, oversized data, duplicate identifiers, publication rollback, conflicting same-time editions, future editions beyond five minutes and drops over ten percent. This catches some feed errors but cannot authenticate the upstream publisher beyond the transport and mirror. Review source changes. The process prints new and changed public rows to standard output and replaces the validated cache in `.quietsignal-public/` by rename. It neither reports removals nor tracks changes outside the four fields. Compare failures with the previous snapshot before relying on freshness.

Rebuild to incorporate accepted changes into a static file. Restart the local server to reload its cached showcase. Netlify attempts a refresh at build time and can fall back to a dated bundled copy. An open page never polls. No scheduling or production alert channel is installed by building this project.

### Private inventory

Use a trusted CycloneDX JSON 1.4–1.7 inventory, up to 5 MiB. The reader supports a component subset, at most 10,000 components, 20,000 dependency rows and 50,000 links. It checks literal versioned package URLs. It does not resolve aliases, version ranges or every ecosystem's version syntax. Suggestions show the first 500 usable identifiers. The application root and explicit dependency links determine the shortest recorded path. Missing rows and ambiguous references are called out. The path display is limited to 50 steps.

If the file includes a vulnerability list, a separate panel compares declared IDs against the catalog for the entire document. It does not infer vulnerability from a component name, a path, a software version or an advisory match. The list may include resolved and unaffected items. Verify the supplier assessment, the installed build and actual use.

The page keeps selections in memory. It has no analytics, remote inventory endpoint, browser storage writes or automatic network calls. Opening a public reference is an explicit navigation to another site. Clearing the file removes the page's references and rendered results, without guaranteeing secure memory erasure. Browser extensions, a compromised host, untrusted exports and shared-device access are outside this boundary. Review and run an offline copy on a trusted device for private checks.

### Evidence and trust

Each build signs the approved fictional example with a fresh Ed25519 key. The private key stays in the build process. Retain the **public** key from the details panel through a trusted channel, separate from the download. Verification is also available independently of the website.

```sh
bun run verify:brief QuietSignal-Example.json TRUSTED_PUBLIC_KEY
```

The compact JSON file contains the format, the evidenceBriefs array and a detached base64url signature. The signed bytes are UTF-8 JSON of the first two fields in order, with the original property order and no extra whitespace. Use the original file. The verifier reports sample expiry separately from signature integrity. A valid signature verifies content against a key. It supplies no independent proof of event truth, signing time, company identity or Chainlink execution. A key supplied by the same untrusted page as a file is insufficient to establish origin.

The fictional scenario clock is fixed at build time. The website contains the permitted sample even when controls hide it. Production controls cannot be implemented by hiding fields in a public document. The local pilot separately reevaluates permissions on access. Downloaded copies cannot be recalled.

The original terrain illustration and icons are rendered locally. Newsreader and Manrope come from pinned Fontsource packages. Their SIL Open Font License notices are included in the exported document.
