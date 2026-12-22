# MS-Bukata Firestore Security Specification

## 1. Data Invariants

1. **Identity & Role Integrity (`users`, `admins`)**:
   - A user document `/users/{userId}` can only be created by the authenticated owner with `role == 'client'` (or `role == 'partner'` in a `writeBatch` alongside `/partners/{userId}` with `status == 'en_validation'`), unless created by a verified admin listed in `/admins/{uid}`.
   - `uid`, `role`, and `createdAt` are immutable for non-admin users (except controlled client -> partner transition with `partners/{uid}` in `en_validation`).
   - PII fields (`phone`, `syntheticEmail`, `recoveryEmail`, `gpsLocation`) are strictly readable only by the document owner (`request.auth.uid == userId`) or a verified admin.
   - `tempPasswordHash` / `tempPasswordExpiresAt` can never be created or forged; only deleted during cleanup.
   - Plaintext passwords must never be stored in Firestore.

2. **Private vs Public Partner Data (`partners`, `partnerPublic`, `partnerCatalogs`)**:
   - `partners/{partnerId}` is **private** (ÉTAPE D): `get` allowed only for the owner (`request.auth.uid == partnerId`) or admin; `list` allowed only for admin.
   - `partnerPublic/{partnerId}` is publicly readable (`get`, `list`) and exposes strictly 11 non-PII fields (no `phone`, `fullName`, `customCommissionRate`, or `warningCount`). Non-admin updates to `bio`, `availabilityNote`, `indicativePriceLabel`, `basePriceFcfa`, `zones` must stay synchronized with `partners/{partnerId}` via `getAfter()`.
   - `services`, `serviceCategories`, `zones`, and `settings` are publicly readable and writable only by verified admins.
   - `partnerCatalogs` are publicly readable; only active (`status == 'actif'`) owning partners (or admins) can create/update/delete items, and `imageUrl` must be empty, null, or `https://...`.

3. **Service Request Lifecycle (`requests`)**:
   - A request requires a valid `clientId` and an existing `partnerId` in `/partners/{partnerId}` (checked via `exists()`, unaffected by private read rules).
   - Only the owning client (`clientId == request.auth.uid`) can create a request with `status == 'en_attente'`, `commissionPaid == false`, and `hasReview == false`.
   - Status transitions are strictly state-gated:
     - Client: `en_attente -> annulee` (`status`, `updatedAt`), or `terminee -> hasReview: true`. Clients cannot touch `declaredAmount`, `commissionRate`, `commissionAmount`, or `commissionPaid`.
     - Partner (owner only): `en_attente -> acceptee` (`partnerPhone` must match `get(/partners/{uid}).data.phone`), `en_attente -> refusee` (`partnerPhone` immutable), `acceptee -> en_cours` (`partnerPhone` immutable), `acceptee | en_cours -> terminee` (requires `partner.status == 'actif'`, `500 <= declaredAmount <= 10000000`, valid `commissionRate`, consistent `commissionAmount`, `commissionPaid == false`), `terminee -> commissionPaid: true`.
     - Terminal states (`refusee`, `annulee`) are locked against further non-admin updates.

4. **Reviews (`reviews/{requestId}`)**:
   - 1 review per request (`reviews/{requestId}` matches `requests/{requestId}`).
   - Can only be created by the request's `clientId` when `requests/{requestId}` exists and has `status == 'terminee'`.
   - Updates restricted to integer `rating` (`1..5`) and `comment`; `clientName` and metadata are locked.

5. **Disputes (`disputes/{disputeId}`)**:
   - Only a participant (`clientId`, `partnerId`, or `openedByUid`) or admin can read a dispute.
   - Only a party to `requests/{requestId}` with exact matching `clientId`, `partnerId`, and `openedByRole` can open a dispute with `status == 'ouvert'`.
   - Only an admin can arbitrate (`en_examen`, `resolu_client`, `resolu_partenaire`) and write `adminResolutionNote`.

6. **Notifications (`notifications/{notificationId}`)**:
   - Readable only by `recipientId`, `senderId`, or admin.
   - Non-admin creation requires a valid `requestId` where sender and recipient are the two parties (or `'admins'`), verified via `getAfter()`.
   - Recipients can only toggle `read`.

7. **Audit Logs (`auditLogs/{logId}`) & Traceability Logs (`logs/{logId}`)**:
   - `auditLogs`: readable and creatable only by verified admins; strictly immutable (`update` and `delete` forbidden).
   - `logs`: `list` admin-only; `get` admin or `actorUid`; non-admin `create` restricted to `actorRole in ['client', 'partner']` and `metadata <= 12` keys; `update` and `delete` forbidden.

8. **FCM Push Tokens (`fcmTokens/{tokenId}`)**:
   - Strictly isolated by owner (`userId == request.auth.uid`) or verified admin.
   - Non-admin `role` must be `client` or `partner` and match `/users/{uid}.role`.

9. **Password Resets (`passwordResets/{resetId}`)**:
   - Legacy admin-purge only: `get`, `list`, and `delete` restricted strictly to verified admins (`isAdmin()`).
   - `create` and `update` are completely forbidden (`if false`), even for admins.
   - No unauthenticated access of any kind is permitted.

## 2. Adversarial Scenarios & Emulator Test Mapping

| ID | Scenario | Expected | Emulator Test File & Case |
|---|---|---|---|
| **S1** | Role Escalation on Signup (`/users/attacker1`, `role: 'admin'`) | `PERMISSION_DENIED` | `tests/rules/identity.test.ts` — `[S1] refuse l’élévation de rôle vers admin à l’inscription` |
| **S2** | Email Spoofing Admin Bypass (`admin@example.com`, `email_verified: false`, UID absent from `/admins`) | `PERMISSION_DENIED` | `tests/rules/ops-and-catalogs.test.ts` — `[S2] refuse write par usurpation e-mail admin@example.com non vérifié absent de /admins et par un client` |
| **S3** | Ghost Field / Shadow Update & financial tampering on `/requests` | `PERMISSION_DENIED` | `tests/rules/requests.test.ts` — `[S3] refuse champs fantômes ou modification financière par le client` |
| **S4** | ID Poisoning on `/requests` (>128 chars or spaces) | `PERMISSION_DENIED` | `tests/rules/requests.test.ts` — `[S4] refuse un ID invalide (>128 caractères ou avec espace/slash)` |
| **S5** | PII Blanket List Read on `/users` | `PERMISSION_DENIED` | `tests/rules/identity.test.ts` — `[S5] refuse list global sur /users à un client, autorise avec filtre uid` |
| **S6** | Unauthorized Commission Tampering (`commissionRate: 0`, mismatched `commissionAmount`, `commissionPaid: true`) | `PERMISSION_DENIED` | `tests/rules/requests.test.ts` — `[S6] clôture : refuse taux 0 %, taux incohérent, montant commission faux ou commissionPaid true` |
| **S7** | Terminal State Mutation (`annulee -> terminee`) | `PERMISSION_DENIED` | `tests/rules/requests.test.ts` — `[S7] refuse toute mutation depuis un état terminal (annulee -> terminee)` |
| **S8** | Fake Review Injection (nonexistent, pending, or third-party request) | `PERMISSION_DENIED` | `tests/rules/requests.test.ts` — `[S8] refuse un avis sur une demande inexistante, non terminée ou appartenant à un tiers` |
| **S9** | Partner Status Self-Activation & `customCommissionRate` override | `PERMISSION_DENIED` | `tests/rules/partners.test.ts` — `[S9] refuse à un partenaire suspendu de passer actif ou modifier customCommissionRate` |
| **S10** | Notification Snooping & tampering by third party | `PERMISSION_DENIED` | `tests/rules/ops-and-catalogs.test.ts` — `[S10] refuse get et update read à un tiers, autorise le destinataire` |
| **S11** | Dispute Self-Resolution (`status: 'resolu_client'`, `adminResolutionNote`) | `PERMISSION_DENIED` | `tests/rules/requests.test.ts` — `[S11] autorise la mise à jour du motif si ouvert, refuse l’auto-résolution client et autorise l’arbitrage admin` |
| **S12** | Audit Log Tampering (`update` / `delete` even by admin) | `PERMISSION_DENIED` | `tests/rules/ops-and-catalogs.test.ts` — `[S12] autorise get/list/create par l’admin mais refuse update et delete même à l’admin` |
| **S13** | Password Reset Access & Enumeration (`/passwordResets`) | `PERMISSION_DENIED` | `tests/rules/identity.test.ts` — `[S13] ...` (unauthenticated, client/partner, admin create/update denied; admin get/list/delete allowed) |

## 3. Running the Emulator Suite

```bash
npm run test:rules
```

The suite runs automatically on every `push` and `pull_request` via `.github/workflows/rules-tests.yml` (Node 22, Java Temurin 17, isolated `demo-ms-bukata` emulator, zero secrets, no deployment).
