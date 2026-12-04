# AUTH-001 — The correct password works after the rate limit expires

| Field | Value |
| --- | --- |
| Implementation | [Auth HTTP suite](../../../test/auth-http.integration.test.ts) › `refuses even the right password while limited and accepts it after the window` |
| Category | AUTH |
| Priority | High |
| Type | API |
| Source requirement | Engineering standards §7, sign-in rate limiting |
| Prerequisites | A test account and a fresh client IP bucket |

## Scenario

Given a client at the sign-in limit, when it sends a valid password before expiry and again after the advertised retry deadline, then the first request is refused and the second opens a session.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Submit five incorrect passwords for the test account. | Each request replies with HTTP 401. |
| 2 | Submit the correct password from the same IP. | The request replies with HTTP 429 and a positive retry delay. No session is created. |
| 3 | Wait for that delay on the wall clock, then submit the correct password once. | The request replies with HTTP 200 and provides a session cookie. |
