# One company can investigate immediately

A signed test report from Alpha says a software update was followed by a connection to a new domain and an unexpected program starting, all within ten minutes. **Alpha sees a private investigation brief on its next read.** No other company needs to report, and Alpha can keep sharing off. The brief gives Alpha a supplier, version, destination, time range and next check. Its team can compare the update and process history with its approved rollout before deciding how to respond.

This is a synthetic, [local pilot](local-pilot.md). A collector supplies the observations. QuietSignal cannot detect activity it never receives. The feed is calculated on request and the visible Incidents page refreshes every 15 seconds. There is no push notification, background endpoint scan or automatic containment.

## Work through the example

1. In a fresh pilot, sign in as the operator. Under **Sharing policy**, issue a participant access file for Alpha. Open it in a separate browser profile and turn off Alpha's evidence sharing.
2. As the operator choose **Suspicious software update**, select **Only Alpha reports** and leave **Restore test memberships, sharing and collectors** unchecked. Start the controlled run.
3. In Alpha's **Incidents**, check **Your private briefs**. One investigation is available. The operator's shared preview is empty. A Bravo participant sees no private lead from Alpha.
4. As operator clear **Only Alpha reports** and run the scenario again. All three companies have private leads. Just two opted in, so no shared incident is released.
5. Turn on Alpha's sharing. The previous report stays private. Start a fresh run with all three reporting and the default disclosure permissions. Approved recipients can now see the shared brief. Withdraw Alpha's consent again and refresh. The shared result disappears and Alpha keeps its private lead.

Each new run replaces the current view. Earlier observations remain in the database. Keep the reset option unchecked when testing opt-out because resetting explicitly re-enables all three test organizations' sharing.

## What changes the result

| Evidence or change | Private result | Shared result |
| --- | --- | --- |
| One full match, including repeated events at one company | Investigate. Distinct events can be grouped. A retry counts once. | One organization still counts once. |
| Only a new connection | Review that connection and look for the rest of the sequence. | Connection-only overlap never establishes the update pattern by itself. |
| Sensitive activity below the full rule threshold | Selected partial matches get a lower-priority review. | Partial activity alone cannot support the full rule. |
| Approval unclear or conflicting | Check authorization on qualifying activity. | Unresolved approval cannot establish an unapproved action. |
| Approved work or no rule match | No warning for that activity. Check coverage before drawing conclusions. | No contribution from that activity. |
| An event reaches the 30-minute boundary after admission | History remains available for this run while the source is active. | This event no longer contributes. |
| Collector revoked | Its reports are excluded and the feed counts the gap. | Its evidence no longer contributes. |
| Recipient access removed | The organization's own feed remains available to active participants. | The removed recipient loses access on the next request. |

For an update, three distinct eligible organizations must report the same supplier, version and normalized destination within the window. At least two must report the full sequence. The third may report only the matching connection. The other [warning rules](website.md) have their own evidence requirements. A shared warning also needs current recipient and indicator permissions. A match is a reason to investigate. It cannot prove a malicious update or a coordinated attack. Silence elsewhere cannot clear Alpha.

## Consent and data boundaries

A report can support sharing only if sharing was on at admission **and** is on at evaluation. Re-enabling sharing can restore still-valid, originally consented evidence. It cannot promote reports received during opt-out, including on duplicate retry. Receiving shared briefs is a separate permission. Removing access cannot recall copies already downloaded.

The [private API](api.md#reading-private-briefs) scopes reads to the signed-in organization. Operators cannot use an operator session to read private briefs. An operator can issue participant credentials, change test membership and inspect the host. One trusted operator controls this simulation. SQLite stores organization and collector IDs, observations and timestamps in plaintext. A key signature establishes who holds an enrolled key, without verifying the event or the independence of companies.

Shared briefs omit contributor identities and source logs. Approved indicators can still be sensitive, especially for rare events. Treat private fields as untrusted data and keep them out of shared tickets, public prompts and agent logs. Use only synthetic examples. Independent company verification, production isolation, confidential execution and remote delivery remain outside this pilot.
