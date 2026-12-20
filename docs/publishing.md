# Website publication

The user-provided repository is https://github.com/Angelnycc/QuietSignal.git. It is public and Git/API access was verified on 2026-10-16. Publish only to this repository. Do not use or modify sports-settlement-oracle.

The tested source belongs on main. The generated, self-contained dist/index.html belongs on the separate gh-pages branch together with .nojekyll. Only approved fictional examples and a dated public catalog are embedded in that website; no raw roster, event records, private access/collector files or backend state should be deployed. The static website contains 22 interactive scenarios in 11 pairs, approved evidence downloads, selective-sharing walkthrough, FAQ and mobile navigation. It does not host the authenticated persistent backend or real monitoring.

For GitHub Pages, the repository owner can select Settings → Pages → Deploy from a branch → gh-pages → / (root) → Save. The expected address is https://angelnycc.github.io/QuietSignal/ after a successful build. Do not describe it as live before Pages activation and successful deployment are verified. If the GitHub integration cannot enable Pages (HTTP 403), prepare and push the branch, then request only that account setting. No CRE API key or personal token is needed in chat.

## Review the current version

Follow [the website guide](website.md) to build an offline review copy. Netlify checks public data at build time. The two public sites also request the validated catalog from the fixed Netlify function when visitors open Supplier watch and hourly while active. See the website guide for caching and offline behavior. The sample verification key changes between builds. Publish the single generated HTML from a clean build and exclude test screenshots, source inventory files and local state.

## Confirmed deployment

GitHub Pages reports status `built` at https://angelnycc.github.io/QuietSignal/. The initial website deployment run 38959195231 and full CI run 38959176127 both completed successfully on 2026-10-16. The public site was built from the gh-pages branch; the main branch holds source and documentation. The exported document passed local browser interactions. A direct HTTP request to the public hostname from this workspace was blocked by the outbound proxy (403), so public-URL browsing from this machine is not independently verified. This proxy response is not a response from the deployed website.

## Refreshed portfolio website (2026-10-17)

The primary portfolio URL is https://quietsignal.netlify.app/. GitHub Pages at
https://angelnycc.github.io/QuietSignal/ is a mirror. Both hosts build the same
`web/index.html` template from `main` using `bun run build:web`. The exporter embeds
five approved fictional scenarios and a hash-based script policy in a single HTML
file, so no API or external script is required. Fixture dates reflect build-time
samples, not current incident validity. Browser consent/recipient switches are
illustrative disclosure controls, not authentication.

GitHub Pages currently deploys the `gh-pages` branch. After main-branch validation
passes, publish the generated `dist/index.html` and `.nojekyll` there. The source
login does not have the OAuth `workflow` scope, so this refresh does not modify
Actions permissions or add automated Pages publishing. Netlify can rebuild from
`main` automatically once its repository connection is enabled. Until a Pages
automation is separately authorized, updates to its branch remain a release step.

To keep the existing Netlify project synchronized, link **that existing project**
to `Angelnycc/QuietSignal`, select `main`, and use the committed `netlify.toml`:

- Build command from netlify.toml is `bun install --frozen-lockfile && (bun run refresh:public || echo "Using the dated public catalog") && bun run build:web`
- Publish directory: `dist`
- Base directory: repository root (empty)

Do not create another Netlify project or upload unrelated source folders. An old
manual-drop deployment does not establish Git integration. Once linked, pushes to
`main` trigger both hosts. Verify Netlify's deployed commit and the Pages workflow
before claiming that a particular revision is live. Generated fixture timestamps
can differ between hosts even when they use the same source commit.
