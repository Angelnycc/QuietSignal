# From a supplier warning to a local check

Run `bun install --frozen-lockfile` with Bun 1.3.11, then `bun run build:web`. Open `dist/index.html` in a current browser. You can also start `bun run dev` and open the loopback home page. The pilot workspace at `/app` remains a separate authenticated application.

## Try it in a minute

1. Open **Explore a warning** and select one of 11 patterns. The two buttons above each story show what changes the decision. Try [possible ransomware](https://quietsignal.netlify.app/#file-encryption) and switch to **Scheduled job**.
2. Use **Check exposure** to trace the service to an example business process or follow a component through a sample app. Choosing another case leaves your own file intact.
3. Download the signed example and open **Verify evidence**. The edited copy changes either a digit of the software version or the minimum number of contributing organizations from three to two. Check both copies with the same public key.
4. Search **Supplier watch** for a product you recognize. Star the supplier to filter this browser tab.

## What counts

These are illustrative rules for synthetic reports. The engine groups by rule and service. The first four rules below also match the software version and normalized domain. Events must be in the last 30 minutes. Each shared brief requires at least three current members who agree to share, plus a permitted recipient. Repeated alerts at one company count once. The examples do not establish real-world precision, independence of the participants, or malicious intent.

| Case | What each company reports | Why its comparison has no brief |
| --- | --- | --- |
| [Sign-in prompts](https://quietsignal.netlify.app/#sign-in-prompts) | One account denies five or more prompts before an unfamiliar device gains access within ten minutes of the first denial | A member leaves, so only two reports can count |
| [Network check-ins](https://quietsignal.netlify.app/#network-check-ins) | A new destination receives six connections with gaps of 55–65 seconds | A reporting outage delays even the last connection past the cutoff |
| [Large upload](https://quietsignal.netlify.app/#large-upload) | At least 500 MB and at least five times normal traffic for a comparable interval go to a new address in ten minutes or less | Fifty alerts describe one retailer’s transfer |
| [Software update](https://quietsignal.netlify.app/#suspicious-update) | Three companies see the same new destination. At least two report an update before the connection and an unusual process within ten minutes of the update | A new cloud address alone is insufficient |
| [Administrator rights](https://quietsignal.netlify.app/#admin-grant) | A regular account gains administrator rights without authorization and grants a second account a role within ten minutes | A temporary promotion was approved |
| [Employee mailbox](https://quietsignal.netlify.app/#mail-forwarding) | Within ten minutes of a sign-in from an unfamiliar device, the mailbox begins forwarding messages to an unapproved external recipient | The destination is an approved archive |
| [Possible ransomware](https://quietsignal.netlify.app/#file-encryption) | One process makes 100 or more files look encrypted across at least three folders in five minutes or less, outside approved work | A scheduled encryption job covers these files |
| [Website routing](https://quietsignal.netlify.app/#domain-change) | An unauthorized record change points a website to an unapproved host, confirmed by two separate lookup services within ten minutes | The host and migration were approved |
| [Cloud keys](https://quietsignal.netlify.app/#cloud-key) | An access key reads at least ten distinct stored secrets within ten minutes of appearing in a new region, outside approved work | A team is replacing credentials on schedule |
| [Wallet transfers](https://quietsignal.netlify.app/#wallet-transfer) | An app receives spending permission and moves tokens from that wallet within ten minutes without a matching payment approval | Treasury confirms the payment |
| [AI app access](https://quietsignal.netlify.app/#ai-access) | A new broad read permission lets an AI app read at least 50 different restricted documents outside its project within ten minutes | The project owner approved those documents |

All seven service rules require a confirmed approval check. An unknown answer never counts as proof of an unauthorized action. Withholding a brief does not establish that an activity is safe. Respond to urgent local warnings immediately.

The active examples use fictional products. Each case links to public background reading. The source does not endorse these thresholds. The collector supplies the local context, such as whether a device is unfamiliar or what volume is typical. QuietSignal evaluates the submitted fields and does not inspect the underlying account, process, packet or file.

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
  N["CISA mirror"] --> O["Validate and refresh public entries"]
  O --> P["Compare declared vulnerability IDs"]
  K --> P
  M --> Q["Review deployment and supplier advice"]
  P --> Q
```

### A real public source

Supplier watch uses CISA's [Known Exploited Vulnerabilities catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog). The committed snapshot is a four-field projection of the [December 18, 2026 mirror](https://github.com/cisagov/kev-data/blob/b1ef00331a9d0310564b42d15796615e02b73a28/known_exploited_vulnerabilities.json). It includes the CVE identifier, supplier, product and addition date. The date above the results identifies the displayed edition. The public Netlify and GitHub Pages sites check the mirror on the first visit to Supplier watch, then hourly while the view is active. A return to the view checks if due. The refresh button requests a check at any time. Netlify may cache a successful public response for five minutes. An unavailable, malformed or older response leaves the current in-memory list visible and reports the failure. Reloading starts from the bundled snapshot. Nothing polls on a visitor’s behalf after the page closes.

The only automatic request from the public client is a fixed GET to the QuietSignal Netlify catalog function. The browser omits credentials and referrer. The function accepts no query or file input, fetches the fixed CISA mirror and returns only validated public fields. As with the page request, the host can observe network metadata such as IP and request timing. Local and offline copies use the bundled list. To refresh those copies:

```sh
bun run refresh:public
bun run build:web
bun run monitor:public
```

The last command repeats the public fetch every hour until stopped. Run a single writer. Optional arguments filter the output by exact vendor name, ignoring case, for example `bun run monitor:public Microsoft Cisco`. The watchlist in the browser lasts for that tab. It never becomes a server subscription.

Only the fixed CISA mirror is contacted by the monitor. It rejects redirects, oversized data, duplicate identifiers, publication rollback, conflicting same-time editions, future editions beyond five minutes and drops over ten percent. This catches some feed errors but cannot authenticate the upstream publisher beyond the transport and mirror. Review source changes. The process prints new and changed public rows to standard output and replaces the validated cache in `.quietsignal-public/` by rename. It neither reports removals nor tracks changes outside the four fields. Compare failures with the previous snapshot before relying on freshness.

Rebuild to incorporate accepted changes into a static file. Restart the local server to reload its cached showcase. Netlify attempts a refresh at build time and can fall back to a dated bundled copy. No background notification channel is installed by building this project.

### Private inventory

Use a trusted CycloneDX JSON 1.4–1.7 inventory, up to 5 MiB. The reader supports a component subset, at most 10,000 components, 20,000 dependency rows and 50,000 links. It checks literal versioned package URLs. It does not resolve aliases, version ranges or every ecosystem's version syntax. Suggestions show the first 500 usable identifiers. The application root and explicit dependency links determine the shortest recorded path. Missing rows and ambiguous references are called out. The path display is limited to 50 steps.

If the file includes a vulnerability list, a separate panel compares declared IDs against the catalog for the entire document. It does not infer vulnerability from a component name, a path, a software version or an advisory match. The list may include resolved and unaffected items. Verify the supplier assessment, the installed build and actual use.

The page keeps selections in memory. It has no analytics, remote inventory endpoint, or browser storage writes. Catalog checks send no file contents, searches or watchlist entries. Opening a public reference is an explicit navigation to another site. Clearing the file removes the page's references and rendered results, without guaranteeing secure memory erasure. Browser extensions, a compromised host, untrusted exports and shared-device access are outside this boundary. Review and run an offline copy on a trusted device for private checks.

### Evidence and trust

Each build signs each approved fictional example separately with a fresh Ed25519 key. The private key stays in the build process. Retain the **public** key from the details panel through a trusted channel, separate from the download. Verification is also available independently of the website.

```sh
bun run verify:brief QuietSignal-Example.json TRUSTED_PUBLIC_KEY
```

The compact JSON file contains the format, the evidenceBriefs array and a detached base64url signature. The signed bytes are UTF-8 JSON of the first two fields in order, with the original property order and no extra whitespace. Use the original file. The verifier reports sample expiry separately from signature integrity. A valid signature verifies content against a key. It supplies no independent proof of event truth, signing time, company identity or Chainlink execution. A key supplied by the same untrusted page as a file is insufficient to establish origin.

The fictional scenario clock is fixed at build time. The website contains the permitted sample even when controls hide it. Production controls cannot be implemented by hiding fields in a public document. The local pilot separately reevaluates permissions on access. Downloaded copies cannot be recalled.

The original terrain illustration and icons are rendered locally. Newsreader and Manrope come from pinned Fontsource packages. Their SIL Open Font License notices are included in the exported document.
