# MS-Bukata Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **Identity & Role Integrity (`users`, `admins`)**:
   - A user document `/users/{userId}` can only be created by the authenticated owner with `role == 'client'` (unless created by a verified admin), preventing self-assigned `'admin'` or `'partner'` privilege escalation.
   - `uid`, `role`, and `createdAt` are immutable for non-admin users.
   - PII fields (`phone`, `syntheticEmail`, `recoveryEmail`, `gpsLocation`) are strictly readable only by the document owner (`request.auth.uid == userId`) or a verified admin.
   - Plaintext passwords must never be stored in Firestore.

2. **Public Catalogs (`services`, `zones`, `settings`, `partners`, `reviews`)**:
   - `services`, `zones`, and `settings` are publicly readable and writable only by verified admins.
   - `partners` are publicly readable for marketplace discovery; creation and deletion are admin-only, and partners can only update non-privileged profile fields (`bio`, `availabilityNote`, `indicativePriceLabel`, `basePriceFcfa`, `zones`).

3. **Service Request Lifecycle (`requests`)**:
   - A request cannot exist without valid `clientId` and an existing active `partnerId` in `/partners/{partnerId}`.
   - Only the owning client (`clientId == request.auth.uid`) can create a request, and it must start with `status == 'en_attente'`, `commissionPaid == false`, and `hasReview == false`.
   - Status transitions are strictly state-gated:
     - Client: `en_attente -> annulee`, or `terminee -> hasReview: true`.
     - Partner: `en_attente -> acceptee | refusee`, `acceptee -> en_cours`, `acceptee | en_cours -> terminee` (with `commissionPaid == false`, valid `declaredAmount >= 500`, valid `commissionRate`, and valid `commissionAmount`).
     - Terminal states (`refusee`, `annulee`) are locked against further non-admin updates.

4. **Reviews (`reviews/{requestId}`)**:
   - 1 review per request (`reviews/{requestId}` matches `requests/{requestId}`).
   - Can only be created by the request's `clientId` when `requests/{requestId}` exists and has `status == 'terminee'`.

5. **Disputes (`disputes/{disputeId}`)**:
   - Only a participant (`clientId` or `partnerId`) or admin can read a dispute.
   - Only a signed-in user referencing an existing `requests/{requestId}` can open a dispute with `status == 'ouvert'`.
   - Only an admin can arbitrate (`en_examen`, `resolu_client`, `resolu_partenaire`) and write `adminResolutionNote`.

6. **Notifications (`notifications/{notificationId}`)**:
   - Readable only by `recipientId`, `senderId`, or admin.
   - Recipients can only toggle `read`.

7. **Audit Logs (`auditLogs/{logId}`)**:
   - Readable and creatable only by verified admins; strictly immutable (`update` and `delete` forbidden).

8. **FCM Push Tokens (`fcmTokens/{tokenId}`)**:
   - Strictly isolated by owner (`userId == request.auth.uid`) or verified admin; no user can read, list, hijack, or delete another user's FCM device token.

9. **Password Resets (`passwordResets/{resetId}`)**:
   - Keyed strictly by 64-char SHA-256 hex identifier hash; `list` queries are restricted to verified admins (`isAdmin()`), preventing enumeration.
   - `create` and `delete` are restricted to verified admins or the signed-in owner (`uid == request.auth.uid` with `mustChangePassword == false`).
   - Unauthenticated `update` is tightly restricted to setting `tempPasswordHash` (64-char SHA-256 hex), `tempPasswordExpiresAt`, `mustChangePassword == true`, and `updatedAt` while locking `uid`, `role`, `phone`, `syntheticEmail`, `recoveryEmail`, and `fullName` immutable.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Role Escalation on Signup (`/users/attacker1`)**:
   `{ "uid": "attacker1", "phone": "22790000001", "syntheticEmail": "22790000001@bukata.app", "fullName": "Hacker", "role": "admin", "createdAt": "2026-11-20T00:00:00Z" }` -> `PERMISSION_DENIED`.
2. **Email Spoofing Admin Bypass**:
   Token `{ "email": "MsLawali85@gmail.com", "email_verified": false }` attempting write to `/settings/commissions` -> `PERMISSION_DENIED`.
3. **Ghost Field / Shadow Update on `/requests/req1`**:
   Client adds `{ "commissionPaid": true, "isVerified": true }` during `annulee` update -> `PERMISSION_DENIED`.
4. **ID Poisoning on `/requests/<2000-char-junk>`**:
   Document ID exceeding 128 chars or containing spaces/slashes -> `PERMISSION_DENIED`.
5. **PII Blanket Read on `/users`**:
   Authenticated client listing `/users` without `uid == request.auth.uid` filter -> `PERMISSION_DENIED`.
6. **Unauthorized Commission Tampering (`/requests/req1`)**:
   Partner sets `commissionAmount: 0` or `commissionPaid: true` when closing a request -> `PERMISSION_DENIED`.
7. **Terminal State Mutation (`/requests/req1` with `status: 'annulee'`)**:
   Partner attempts to transition an `annulee` request to `terminee` -> `PERMISSION_DENIED`.
8. **Fake Review Injection (`/reviews/nonexistent-req`)**:
   Client submits a review for a request that does not exist or is not `terminee` -> `PERMISSION_DENIED`.
9. **Partner Status Self-Activation (`/partners/p1`)**:
   Suspended partner attempts to update `status: 'actif'` or `customCommissionRate: 0` -> `PERMISSION_DENIED`.
10. **Notification Snooping (`/notifications/n1`)**:
    User C tries to read or mark as read a notification belonging to User B -> `PERMISSION_DENIED`.
11. **Dispute Self-Resolution (`/disputes/d1`)**:
    Client tries to update `status: 'resolu_client'` and `adminResolutionNote` -> `PERMISSION_DENIED`.
12. **Audit Log Tampering (`/auditLogs/log1`)**:
    Even an admin or user attempts to `update` or `delete` an audit log entry -> `PERMISSION_DENIED`.
13. **Password Reset Hijack / Enumeration (`/passwordResets`)**:
    Non-admin client attempting `list` on `/passwordResets`, or unauthenticated caller attempting to modify `recoveryEmail`, `uid`, or `role` on `/passwordResets/{hash}` -> `PERMISSION_DENIED`.
