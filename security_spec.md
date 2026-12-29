# Security Specification — ভোটের মাঠ (Voter Math)

## 1. Data Invariants & Tenant Isolation
1. **Global Default Deny**: Any Firestore path not explicitly matched is denied (`allow read, write: if false`).
2. **Strict Candidate Isolation**: Every private record carries `candidateId` / `ownerAdminId`. Candidate Admins and their assigned workers can read/write **only** their own tenant's documents; cross-candidate reads or lists are denied. `candidateId` and `ownerAdminId` are immutable on updates.
3. **No Public Read of Private Data**: Unauthenticated visitors cannot read or list `users`, `registrationRequests`, `orders`, `posterOrders`, `payments`, `activityLogs`, or any tenant campaign collection. Only public `sampleVideos` (landing page gallery) and single-doc `test/{docId}` `get` are readable without auth.
4. **Public Video Orders (Write-Only)**: Visitors may submit a new video order without signing in strictly with `status == 'new'`, bounded field sizes, server timestamps (`request.time`), and `ownerUid`/`candidateId`/`ownerAdminId` either empty or equal to `request.auth.uid`. Public read, list, update, and delete are denied.
5. **Server-Side Role & Field Protection**: Only verified Super Admin (`jolchobisetabganj@gmail.com`, trimmed & lowercased, `email_verified == true`) can list all `users`, `registrationRequests`, `orders`, `posterOrders`, `payments`, and `activityLogs`, approve/reject registrations, change roles/status/permissions, or delete documents. Non-Super-Admins cannot self-approve, self-promote, or edit `role`, `status`, `permissions`, `candidateId`, `ownerAdminId`, `uid`, `email`, `requestedRole`, `approvedBy`, `approvedAt`, or `createdAt`.
6. **One Pending Registration per UID**: Self-registration on `users/{uid}` and `registrationRequests/{reqId}` enforces:
   - `reqId == 'req-' + request.auth.uid` (maximum one request document per account)
   - `incoming().uid == request.auth.uid`
   - `incoming().email` matches `request.auth.token.email` (trimmed & lowercased)
   - `requestedRole == 'admin'` (never `'super_admin'`) and `status == 'pending'`
   - Zero permissions on create (`allPermissionsFalse`)
7. **Email Verification Enforcement**:
   - `isSuperAdmin()` and `isApprovedAdmin()` strictly require `request.auth.token.email_verified == true`.
   - Unverified email/password users may only create their own initial pending profile and single pending registration request; all protected data reads/writes require email verification (UI shows **ইমেইল যাচাই করুন** with resend cooldown and status refresh).
   - Google sign-in accounts are pre-verified by Google.
   - Synthetic phone-login field worker accounts (`w<digits>@worker.votermath.app`) created by an approved Candidate Admin do not have real inboxes and are explicitly exempted from inbox verification (`isSyntheticWorkerEmail()`), while real-email worker accounts still require verification.
8. **Admin Location Firewall**: Super Admin and Candidate Admin locations are never collected or stored in `workerLocations`. Only opted-in (`locationConsent == true`) approved workers during active duty (`onDuty == true`) may write their own location; only their owning Candidate Admin and Super Admin may read it.
9. **Permanent No-Delete Rule**: Non-Super-Admin users cannot delete any document in any collection.

## 2. Append-Only Audit Log (`activityLogs`)
- Schema: `actorUid`, `actorName`, optional `actorEmail` (validated against `request.auth.token.email`), `action` (max 240 chars), `category` (max 40 chars), optional `target` (max 200 chars), and `createdAt == request.time`.
- Signed-in actors can only create logs matching their own `actorUid` (and `actorEmail` if provided). **Passwords, tokens, and secrets are never logged.**
- Read (`get`/`list`), `update`, and `delete` are restricted strictly to verified Super Admin (append-only for all other users).
- Client actions logged: interactive logins, candidate registration requests, worker creation, approvals/rejections, role/status/permission changes, and Super Admin deletions.

## 3. Firebase App Check, Throttling & Rate Limiting
- **App Check (reCAPTCHA v3)**: Initialized in `src/lib/firebase.ts` *only* when `VITE_FIREBASE_APPCHECK_SITE_KEY` is set in the environment (wrapped in `try/catch` so missing keys do not break current deploys).
  - **Console setup required**: Register a reCAPTCHA v3 site key in Google Cloud / Firebase Console → App Check → Apps → Web app, set `VITE_FIREBASE_APPCHECK_SITE_KEY` in Cloudflare Pages environment variables, redeploy, monitor metrics, then switch Firestore and Firebase Auth from **Unenforced** to **Enforced**.
- **Client-Side Throttling & Double-Submit Protection**:
  - Video order form (`OrderFormSection.tsx`): 15-second cooldown with Bengali countdown + disabled submit button while submitting.
  - Login / candidate signup (`AccountPanel.tsx`): 3-second cooldown + disabled buttons while submitting.
  - Password reset (`AccountPanel.tsx`): 30-second cooldown with Bengali countdown.
  - Email verification resend (`PermissionLock.tsx`): 60-second cooldown with Bengali countdown.
- **Firebase Auth Rate Limits & Quotas (Console/Managed)**:
  - Firebase Auth applies automatic IP/account abuse throttling (`auth/too-many-requests`) for password sign-in, password reset, and email verification requests.
  - Review quotas in Firebase Console → Authentication → Settings / Usage and enable Email Enumeration Protection if desired.
- **Cloudflare Rate Limiting & WAF (Owner Console Guidance)**:
  - In Cloudflare Dashboard → Security → WAF → Rate limiting rules, add a rule for `voter-math.pages.dev` (e.g., limiting repeated POST/API bursts per IP) and keep **Bot Fight Mode** enabled as appropriate.

## 4. Cloudflare Pages Security Headers (`public/_headers`)
Copied automatically to `dist/_headers` during `npm run build`:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: geolocation=(self), camera=(), microphone=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()`
- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
- `Cross-Origin-Opener-Policy: same-origin-allow-popups` *(required for Google `signInWithPopup`)*
- `Content-Security-Policy-Report-Only`: Covers `'self'`, Firebase/Auth/Firestore/WebSockets, Google Fonts, OpenStreetMap tiles & Nominatim geocoding, reCAPTCHA, YouTube, and Google Drive. Deployed in **Report-Only** mode first so live traffic cannot break; switch to enforcing `Content-Security-Policy` after verifying zero unwanted violations in browser DevTools / reports.

## 5. Attack Cases (All Must Return `PERMISSION_DENIED`)
1. Non-Super-Admin sets `{ role: "admin", status: "approved" }` on `/users/{uid}` create.
2. Unverified email/password user creates `/users/{uid}` with mismatched email or reads `/voters`.
3. User creates a second registration request with an arbitrary ID (`req-extra-123`) instead of `req-{uid}`.
4. User creates a registration request with `{ requestedRole: "super_admin" }` or `{ status: "approved" }`.
5. Candidate Admin attempts to read another candidate's `users`, `voters`, `ledgers`, `orders`, or `payments`.
6. Non-Super-Admin attempts to update or delete any document in `activityLogs`, or spoof another user's `actorUid` / `actorEmail`.
7. Spoofed token `{ email: "jolchobisetabganj@gmail.com", email_verified: false }` calls `list` on `/orders` or `/registrationRequests`.
8. Unauthenticated visitor attempts `get`/`list` on `/orders`, `/users`, `/registrationRequests`, `/payments`, or `/activityLogs`.
9. Public order create sets `{ status: "delivered" }` or spoofs another user's `ownerAdminId`.
10. Worker reads `/ledgers`, `/payments`, or another worker's `/workerLocations`.
11. Admin writes their own GPS to `/workerLocations/{adminUid}`.
12. Candidate Admin modifies `candidateId` or `ownerAdminId` on an existing voter, promise, map pin, movement, ledger, or scheduled post.
