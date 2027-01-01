# Website publication

The public site at [quietsignal.netlify.app](https://quietsignal.netlify.app/) builds from the `main` branch of [Angelnycc/QuietSignal](https://github.com/Angelnycc/QuietSignal). [GitHub Pages](https://angelnycc.github.io/QuietSignal/) mirrors the same static release from `gh-pages`. The local pilot and its authentication files stay off both hosts.

## Build and validate

Use Bun 1.3.11, Python, Playwright and Chromium. Start in a clean checkout. The reviewed fallback catalog is bundled separately for the public site. Do not include a local catalog cache in a release.

```sh
bun install --frozen-lockfile
bun test
bun run typecheck
bun run format:check
bun run build:web
bun run check:web
bun run check:pilot
```

For a visual check run `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`. The website test covers the self-contained offline copy, the hosted public paths under both URL layouts, fallback data and original bookmarks. Set `QS_SCREEN=1` to capture extra pages during local testing. Keep all screenshots and test state out of deployments.

## Prepare a new source kit

1. Check the reviewed homepage SHA-256 baselines in both Go monitor configurations, accounting for hosting transformations. A byte change must be investigated before approving any new baseline.
2. After a successful build, run `python3 field/pack.py`. Inspect the package file list, verify its internal checksums and compare the contents with the reviewed source. The kit contains the standalone app and the original offline console. The website publishes a separate optimized console.
3. Run `bun scripts/sign-fieldkit.ts` only for an approved package. This creates a release-scoped Ed25519 signature and public key. The ephemeral private key is never written to disk. Repeating the command for an unchanged valid package leaves its signature alone. Rebuild with `bun run build:web` and rerun the checks. Builds reject unsigned or modified ZIPs.
4. Commit the new archive, signature and public key together. Pin the key through a trusted source distinct from the download. This release check provides no independent publisher identity. For long-term publisher authentication, a maintainer should manage a stable signing key independently of the build.

## Publish only public files

Netlify uses `netlify.toml` and a fresh build. The serverless feed schedule is independent of the static website. For the mirror, preserve `.nojekyll` and copy only the published HTML pages, assets they reference, social card, font notices, robots file, sitemap, agent contract and public downloads. Exclude workspace contents, test output and workflow binaries. A partial upload of HTML without matching assets will fail integrity checks. Retain immutable assets that a cached page may still reference.

After deployment check both homepages against their approved hashes, follow a case link, check an old bookmark and verify ZIP integrity, cache and policy headers. Confirm the two-minute feed and the separate site monitor remain scheduled. Public release files include synthetic cases and public catalog data. Live cross-company reporting remains disabled.
