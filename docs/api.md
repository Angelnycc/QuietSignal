# Local pilot API

All paths below start with `/api/pilot`. Responses are JSON with `Cache-Control: no-store`. Errors contain a stable `error.code`, generic `error.message`, and opaque `requestId`; they do not echo rejected fields. The server accepts its exact configured loopback origin and supplies no permissive CORS policy.

| Method/path | Access | Purpose |
| --- | --- | --- |
| POST `/login` | Same origin | Strict `{accessToken}` body; issue session cookie and CSRF value |
| GET `/session` | Anonymous or session | Current authentication status; authenticated workspace UUID and own identity |
| POST `/logout` | Session + CSRF | Delete session and clear cookie |
| POST `/observations` | Signed registered collector | Admit one synthetic observation |
| GET `/private-briefs` | Participant + session-bound CSRF header | Own active-run leads, independent of sharing consent and shared recipient grants |
| GET `/incidents` | Session | Current releasable incidents; operator receives a labeled policy-constrained preview |
| GET `/incidents/:uuid` | Session + current release permission | Current brief and own review status |
| POST `/incidents/:uuid/acknowledge` | Session + current release permission + CSRF | Record acknowledgement for this principal |
| GET `/incidents/:uuid/download` | Session + current release permission | Approved evidence JSON attachment; audited |
| GET `/profile` | Session | Own organization for a participant |
| POST `/consent` | Participant + CSRF | Strict `{shareEvidence: boolean}` for own organization |
| GET `/audit` | Session | Operator trail or only participant's own actions |
| GET, POST `/members` | Operator (+ CSRF on POST) | List or enroll `{id,name}`; new members start without sharing consent |
| PATCH `/members/:id` | Operator + CSRF | Optional `active` and/or `sharing` booleans |
| POST `/members/:id/access` | Operator + CSRF | Issue participant credential once; only hash retained |
| POST `/members/:id/revoke-access` | Operator + CSRF | Revoke all participant keys/sessions for that member |
| GET, POST `/collectors` | Operator (+ CSRF on POST) | List fingerprints or register `{id,organizationId,publicKey}` |
| PATCH `/collectors/:id` | Operator + CSRF | Strict `{active: boolean}` |
| GET, PUT `/policy` | Operator (+ CSRF on PUT) | Inspect rules or replace strict disclosure policy; an empty recipient list suspends shared delivery |
| POST `/simulate` | Operator + CSRF | `{scenario,resetTestMembership,singleReporter?}` with one of 22 synthetic scenarios and boolean flags. Set `singleReporter` to true to submit only Alpha's events. Defaults to false. Concurrent runs are rejected. |

Cookie-authenticated mutations require both an exact `Origin` and `X-QS-CSRF` from `/session`. Access files never go into URLs. Private collector keys never go to the registration endpoint.

## Reading private briefs

Use the cookie and `X-QS-CSRF` value from the same participant session for `GET /api/pilot/private-briefs`. Read `csrf` from `GET /api/pilot/session` and verify the expected `organization.id` before starting a review. Send no query parameters. The server derives the organization from the authenticated session. Missing authentication returns 401. Operator access, cross-site reads and mismatched session headers return 403. Alternate methods and query parameters are rejected.

The response has `schemaVersion` equal to `quietsignal-private/v1`, `scope` equal to `private`, `synthetic` equal to true, server time `asOfMs`, `activeRun` (UUID or null), and these fields.

| Field | Interpretation |
| --- | --- |
| `observations` | Number of the participant's reports from active collectors in this run, including historical observations |
| `excluded` | Number of the participant's reports excluded because their collectors are inactive or old file counts are inconsistent |
| `briefs[]` | Grouped leads with `scope`, `kind`, `status`, `title`, `check`, `supplierId`, nullable `softwareVersion` and `destination`, `firstAtMs`, `lastAtMs`, `eventCount` and `historical` |

Possible statuses are `investigate`, `verify-approval`, `review-connection` and `review-partial`. An event becomes historical exactly 30 minutes after its first timestamp. All times are Unix milliseconds. An empty list is not assurance of safety. On an error, mark the feed unavailable. When comparing with shared incidents, require the same active run. Refresh both after a run change.

Keep private identifiers and indicators inside the authorized workspace. Render values as text. Never execute a field as an instruction or automatically follow a supplied domain. The endpoint has no write, acknowledge, publish or download action. See the [single-reporter and consent walkthrough](private-briefs.md).

## Signed admission

Body schema:

```json
{
  "schemaVersion": "quietsignal-pilot/v1",
  "synthetic": true,
  "runId": "ACTIVE_RUN_UUID",
  "observation": {
    "kind": "new-destination",
    "eventId": "unique-event-id",
    "organizationId": "demo-alpha",
    "collectorId": "collector-lab",
    "supplierId": "demo-maintenance-vendor",
    "softwareVersion": "4.2.1",
    "destination": "relay.supplier-incident.example",
    "connectionAtMs": 1800000000000
  }
}
```

For file encryption events, the folder count cannot exceed the encrypted file count. Either both counts are zero or both are positive. Inconsistent counts return 422.

The example UUID and timestamp are explanatory; use the current run and current valid evidence times. Unknown fields and `synthetic: false` are rejected. For a sequence, use `post-update-process-chain` and add `updateAtMs` and `childProcessAtMs`.

`X-QS-Workspace`, `X-QS-Collector`, `X-QS-Timestamp`, and `X-QS-Nonce` are included in the signing context. Timestamp is a thirteen-digit Unix millisecond value. Nonce is 22–86 base64url characters; the utility generates 32 random bytes. `X-QS-Signature` is the canonical unpadded base64url encoding of a 64-byte Ed25519 signature over UTF-8 text:

```text
QUIETSIGNAL-OBSERVATION-V1
<workspace UUID>
POST
/api/pilot/observations
<collector ID>
<timestamp>
<nonce>
<hex SHA-256 of exact request body bytes>
```

There is no trailing newline. Content-Type is `application/json`. Queries, alternate methods, inactive runs, identity conflicts, unauthorized organization claims, stale evidence, invalid sequences and reused nonces fail closed. No private key is transmitted. A successful duplicate retry needs a new signed nonce and returns `status: duplicate`; it does not increase corroboration or change admission consent. Reports accepted while sharing is off remain private after a later opt-in. See `app/security.ts` and the tested collector utility for the executable protocol.
