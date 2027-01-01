# Selective evidence sharing

QuietSignal should quietly share relevant threat evidence with trusted participants, while withholding unnecessary sensitive context. Confidential processing is a means to that outcome. An aggregate warning alone is insufficient for a useful investigation.

## First response at one company

An active participant can read its [private review queue](private-briefs.md) without opting into contribution or receiving shared warnings. Only records admitted with consent can count toward release. Current consent, current membership, evidence age, collector status, disclosure policy and recipient permissions are rechecked. An older record with no admission consent stays private. No shared warning can establish that other customers were unaffected.

## Member evidence brief

The contributor's policy must authorize each released field and its recipients. Start with an allowlist; do not attempt to clean and forward arbitrary raw logs.

| Potentially useful evidence | Information to withhold by default |
| --- | --- |
| Suspicious public destination or available artifact hash | Internal hostnames, private IPs, employee or customer identifiers |
| Relevant software supplier and version | The contributor's full software inventory or customer relationships |
| Approved service and description of the qualifying activity | Employee names, mailbox recipients, file paths, private website names, secrets, wallet addresses, balances, document text |
| Sanitized update → connection → unusual process sequence | Full command lines, access tokens, file contents, unrelated events |
| Coarse observation window and alert expiry | Exact timestamps when unnecessary for investigation |
| Threshold corroboration and evidence provenance | Contributor identities and each contributor's detailed report |
| Reason for the warning and known evidence limitations | An unsupported declaration that activity is malicious |

A service brief uses a fixed service name, activity area and rule explanation. Network briefs include an approved software version and domain. All [supported warnings](website.md) include investigation steps, a coarse search window, minimum counts, expiry and a synthetic-source limitation. File hashes, detailed sanitized process evidence, verification that events actually occurred, and remote encrypted delivery require additional implementation.

Example intended member message:

> Multiple enrolled organizations observed connections to relay.example after updating MaintenanceTool to version 4.2.1. Supporting reports include an unusual process sequence. Investigate this destination and version in your own environment. This pattern is corroborated; maliciousness is not established. Evidence window and expiry are supplied with the brief.

## Audience and processing boundaries

- Source organizations retain their full records. Authorized confidential processing evaluates narrowly scoped evidence.
- Authenticated, eligible recipients receive only the policy-approved evidence brief over a protected channel. They do not receive other participants' full logs.
- Public or on-chain records must not expose the member brief by default. Record only deliberately approved metadata or appropriately hiding commitments, if a public audit trail is needed.
- Small cohorts, distinctive evidence, and timing can still reveal identities indirectly. Membership-query controls and disclosure review are necessary; redaction alone does not guarantee anonymity.
- Evidence provenance describes the source and verification performed. It does not guarantee that an upstream system reported the truth.

## Current state

The synthetic fixture service exposes fictional records to the developer. `buildEvidenceBriefs` recomputes corroboration using only evidence from members whose roster entry explicitly permits consortium evidence sharing, and only suppliers, software versions, warning types and destinations approved by the separate disclosure policy. Policies without explicit supplier signal entries retain update-only permission. New signal entries bind the warning type to an approved domain for that supplier. The global domain allowlist also applies. Unapproved source fields never become display text. Recipients must be active, unexpired roster members and listed in the policy. The `/api/member-demo` endpoint uses a fixed fictional recipient; these policy checks are not production authentication.

`shareEvidenceWithConsortium` governs release of member briefs. It does not disable aggregate correlation; membership revocation (`active: false`) excludes contributions from both. A real deployment must define and obtain the permissions for both processing and each form of disclosure.

The authenticated `/api/pilot` workspace now enforces local operator/participant sessions, per-organization consent, current membership/collector activation, release allowlists, and per-request brief authorization. Signed synthetic collectors, persistent incidents and a scoped local audit trail are implemented. The operator preview follows release rules. Downloaded briefs cannot be recalled.

The CRE workflow still reads fictional fixtures and returns aggregate status only; it does not consume pilot records or deliver member briefs. Production identity, encrypted remote delivery, deployed confidential processing and proof that source events actually occurred remain separate milestones. Registered collector signatures verify key possession only. See [the local pilot guide](local-pilot.md) and [security model](security-model.md).
