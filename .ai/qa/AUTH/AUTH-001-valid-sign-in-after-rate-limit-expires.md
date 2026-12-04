# AUTH-001 — Valid sign-in after the rate limit expires

| Field | Value |
| --- | --- |
| Implementation | [`test/auth-http.integration.test.ts`](../../../test/auth-http.integration.test.ts) › `refuses even the right password while limited and accepts it after the window` |
| Category | AUTH |
| Priority | High |
| Type | API |
| Source requirement | `.ai/docs/security/threat-model.md` (T-03) |
| Prerequisites | The test creates a user and uses one client address throughout. |

## Scenario

Given a user whose client address has exhausted the sign-in limit, when the user supplies the correct password during the limit and then retries once after the server's advertised window, then the first request is refused and the retry opens a session.

## Steps

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Send the configured number of sign-in requests with the wrong password from one address. | Each attempt returns 401. |
| 2 | Immediately send the correct password from that address. | The response is 429, specifies a positive `X-Retry-After`, and sets no session cookie. |
| 3 | Wait for that interval on the wall clock, then send the correct password once. | The response is 200 and sets a session cookie. |
