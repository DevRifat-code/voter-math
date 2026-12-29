# Security Specification — ভোটের মাঠ (Voter Math)

## 1. Data Invariants
1. **Permanent No-Delete Rule**: Non-admin users can NEVER delete any record in `users`, `orders`, `sampleVideos`, `voters`, `workers`, `promises`, `mapPins`, `movements`, `ledgers`, `scheduledPosts`, `workerLocations`, `campaigns`, or `activityLogs`. Only verified Master Admin (`mdrifathossainpersonal@gmail.com` with `email_verified == true`) can delete records.
2. **No Self-Privilege Escalation**: Creating or updating a user profile can never assign `role: 'admin'`, `role: 'worker'`, `status: 'approved'`, or enable any permission flag. Only Master Admin can approve accounts, change roles, or toggle permissions.
3. **Admin Location Firewall**: Master Admin's location can never be written to `/workerLocations/{uid}`, and non-admins can never `get` or `list` `/workerLocations`. Workers can only update their own document after explicit opt-in (`locationConsent == true`) and `role == 'worker'`.
4. **Approval Gate for Posts**: Non-admins can create or update scheduled posts only as `draft` or `pending`, never jumping directly to `approved`. Once `approved` by admin, the owner can transition it to `posted`.
5. **PII Isolation & Query Enforcement**: Every `list` query on private collections enforces `resource.data.ownerUid == request.auth.uid` or `isAdmin()`.
6. **Public Orders Safety**: Unauthenticated visitors may submit a new video order strictly with `status == 'new'` and bounded field sizes; they cannot read, list, edit, or delete orders.
7. **Immutable Ownership & Timestamps**: `ownerUid` and `createdAt` cannot be modified after creation; `createdAt`/`updatedAt` strictly verify against `request.time`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Non-admin sets `{ role: "admin", status: "approved" }` during `/users/{uid}` create.
2. Non-admin updates own `/users/{uid}` with `{ permissions: { video: true } }`.
3. Non-admin attempts `deleteDoc` on own `/voters/{voterId}`.
4. Non-admin attempts `deleteDoc` on own `/promises/{promiseId}`.
5. Non-admin attempts `getDocs(collection(db, 'users'))` without admin claim.
6. Spoofed token `{ email: "mdrifathossainpersonal@gmail.com", email_verified: false }` calls `list` on `/orders`.
7. Public order create sets `{ status: "delivered", candidateName: "Test", ... }`.
8. Non-admin creates `/scheduledPosts/{id}` with `{ status: "approved" }`.
9. Worker calls `getDocs(collection(db, 'workerLocations'))` to read another worker's location.
10. Admin tries to write their own GPS to `/workerLocations/{adminUid}`.
11. Unconsented user (`locationConsent: false`) writes to `/workerLocations/{uid}`.
12. Shadow-update injecting ghost field `{ hacked: true }` into `/voters/{id}` or oversized 2000-char `voterId`.
