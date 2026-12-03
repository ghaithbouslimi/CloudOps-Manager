# Permissions and session security

The use-case diagram places authentication, profile, dashboard, monitoring and resource browsing within every role. DevOps additionally manages servers, applications, alert thresholds and incident handling. Admin additionally manages users, teams, projects and environments. Team membership is organizational metadata; it is not an undocumented tenant boundary.

| Action | ADMIN | DEVOPS | VIEWER |
| --- | --- | --- | --- |
| Login/logout and own profile read/update | Yes | Yes | Yes |
| Browse projects, teams, environments | Yes | Yes | Yes |
| Browse servers, applications, metrics, rules, incidents, dashboard | Yes | Yes | Yes |
| Create/update/delete servers and applications | Yes | Yes | No |
| Create/update/disable/delete eligible alert rules | Yes | Yes | No |
| Run deterministic simulated measurements | Yes | Yes | No |
| Acknowledge or resolve incidents | Yes | Yes | No |
| Create/update/delete teams, projects, environments | Yes | No | No |
| List/create/update/delete eligible users; assign roles/team | Yes | No | No |

Every protected endpoint uses NestJS authentication and role guards. Role checks also cover detail routes and direct HTTP requests. Frontend action visibility improves usability and provides no security guarantee. Deny by default for missing/unknown roles. Read current user role from the database on every authenticated request, so role changes and deleted accounts affect existing JWTs.

Own-profile PATCH only allows name and password; rejecting role/email/teamId prevents mass-assignment privilege escalation. Administrative user updates are separate. Protect the last admin and the active admin from accidental self-deletion. Passwords are salted, hashed using an appropriate adaptive hash, never returned or logged, and supplied to the API only over trusted local HTTP or production HTTPS. Public registration is unnecessary; bootstrap uses a dedicated administrator command.

The same-origin session uses an expiring JWT in an HttpOnly, SameSite=Strict cookie. Secure is true for HTTPS. The browser sends relative `/api` requests. The API checks every unsafe request's Origin against exact configured APP_ORIGIN, including login/logout. Do not allow wildcard CORS credentials. API tools must send the approved Origin explicitly. A rejected Origin returns 403 before mutation. Login has bounded per-client attempt rate limiting and a generic invalid-credentials response. Trust-proxy configuration must reflect the actual reverse proxy, never arbitrary client forwarding headers.

Acceptance includes all three roles, unauthenticated requests, direct VIEWER mutation (403), own-profile `{role:"ADMIN"}` rejection, a changed role with an existing cookie, invalid/missing Origin, expired JWT, unknown user, invalid credentials, and password-hash absence in every user response. A check is only recorded as passed after it runs; see the acceptance report for actual results.
