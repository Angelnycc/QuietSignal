# QuietSignal Update Desk

## Try the product in two minutes

1. Open QuietSignal.html in a current desktop browser. No installation or sign-in is needed. If a preview disables scripts, download and open the file in the browser itself.
2. The fictional Harbor Studio review starts with seven computers meeting the target, two below and three unresolved. Select Device 02, then Simulate • Meets target. The total changes to eight. Open Review & export to see exactly what a client could receive. The example stays labeled.
3. Choose Check my browser for a one-off comparison. Get the installed version in the Help or About menu. Review the dated Stable release reference or enter the minimum approved by your IT team. A version comparison alone cannot identify a compromised computer.
4. Choose Explore site for the broader site, existing supplier watchlist, software dependency checks, evidence examples and 22 fictional cases. A local copy contains a dated catalog. It does not subscribe to live alerts.

## Run an authorized client review

The reviewer owns the roster. Decide the scope first, using a reliable inventory. Include laptops that are offline or do not have the management agent. Use a different review for each client, browser, release channel and platform minimum. Keep Windows and Mac separate if their thresholds differ. Duplicate mappings, missing machines and user-supplied versions can distort the result.

1. Choose New review. Give it a private project alias and the total number of computers, up to 250. One computer can be a whole review. The app creates numbered slots. Keep the mapping of numbers to people or devices in your own authorized system.
2. Record a version you just checked, import existing results or request a signed reply. The desk stores the result and time. Exact observed versions are discarded from the data model. Imported records count as operator entries.
3. Select a computer in Follow up. If it falls below the minimum, update through an approved channel, relaunch, and recheck. A missing or inconclusive reply cannot count as passing. Results expire 24 hours after the observation. A newer result supersedes an older one and invalidates its outstanding request. Do not enter an older reading as if it were current.
4. Preview the client copy. Use a trusted delivery channel and verify the intended recipient. The export lists the browser, minimum, counts, time, evidence sources and next steps. It is unsigned. Small groups, times and counts may identify people indirectly. Review the risk before sharing. A previous export is the comparison point, regardless of whether you actually sent it.
5. Select Save private review after any change and before closing the page. The private JSON file includes the alias, slots, request codes, signed replies, times and previous count. Store it in an approved encrypted location with restricted access. It is unencrypted and editable. Only reopen files you trust. The application never recalls a downloaded file or purges your disk. Use an agreed deletion date and remove obsolete downloads and backups under your policy.

### Import a plain CSV

Export only the three fields below from your own tool. Do not import raw device logs, names, user accounts or credentials. Use the supplied template, keep the original header and remove rows for which you have no result. Record UTC time to the second, with no fractions. Do not include quotes or extra columns. An example of the format follows. Replace the timestamp with the actual observation time.

```csv
slot,version,checked_utc
1,159.0.0.1,2026-12-21T06:00:00Z
2,unknown,2026-12-21T06:00:00Z
```

An omitted slot keeps its existing status, subject to expiration. Duplicate slots, versions outside the format, future times and stale readings reject the entire import. A file must be within 32 KB. The desk does not preserve original CSV data or perform an automatic import from a remote management platform.

### Optional Go check on Mac or Windows

This developer pilot includes source. It has no installer or background agent. Use it only on an authorized test computer, as a regular user, with Go 1.25.3 or later. Review the code under device before use. The Mac version checks system and current-user Applications folders using plutil. Windows checks standard system and current-user folders using a fixed Windows PowerShell file metadata read. A missing copy, permission issue or unsupported version can yield an inconclusive reading. Custom, portable, other-user, beta and running instances may be missed. On other operating systems the collector answers unknown.

1. In Update desk, select an actual numbered slot, click Request signed check and copy the request. Save the private review if you plan to close the page. Give the owner only the request code and the approved checker, never the private review. The request is valid for 24 hours from slot creation or renewal. A later check replaces the old request.
2. On the owner's machine, open Terminal or PowerShell inside the supplied device directory. Run the commands below.

```sh
go test ./...
go run .
```

3. Paste the single QS1 request into the running program. Confirm the product and minimum before entering yes. The tool shows the outcome locally. Consent again to generate the reply. No automatic sharing occurs. Do not execute the request itself as a shell command.
4. Paste the returned QS1 line into the original slot. Confirm the 24-character code with the known owner over an independent, trusted channel. Select Verify and record. The browser requires Ed25519 support, so use a recent browser with a local file or HTTPS. If blocked, use a manual check and keep its origin clear.
5. Ask the owner to confirm the result against the browser's About screen. Record discrepancies, including cases where the on-disk copy differs from a running process. Do not distribute binaries broadly before native testing, independent review and platform signing.

The checker uses only Go's standard library. The one-time public key and signature cover the exact request, observation time, result and public key. The confirmation code binds to the entire reply. This detects edits but cannot establish who holds the key, which machine was used or whether a reading is true. A person controlling a machine can fabricate readings. The private review has no tamper-proof history. Restoring an older copy can reopen a request. Repeated minimum-version questions could narrow the version someone has. Confirm the purpose and limit requests.

## Choosing a minimum

The desk includes dated Stable channel examples reviewed on 21 December 2026. The reference buttons do not update automatically. Confirm the exact release and platform before a real decision. Rollouts, backports and extended channels differ. Meeting a minimum says nothing about unrelated security flaws.

- [Google’s Windows Stable release data](https://chromiumdash.appspot.com/fetch_releases?channel=Stable&platform=Windows&num=1) and [Mac Stable release data](https://chromiumdash.appspot.com/fetch_releases?channel=Stable&platform=Mac&num=1)
- [Microsoft Edge Stable release notes](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-relnote-stable-channel)
- [How to update and relaunch Chrome](https://support.google.com/chrome/answer/95414)
- [NIST definition of enterprise patch management](https://csrc.nist.gov/glossary/term/enterprise_patch_management)

## What stays separate

The desk needs no Chainlink account and sends no device readings to CRE. The earlier web availability simulation is independent. The signed response format is a separate local pilot. It does not enroll organizations in the network or count toward a shared intelligence alert. The existing Verify evidence page handles the earlier example evidence format. This desk verifies its own replies in the matching slot.
