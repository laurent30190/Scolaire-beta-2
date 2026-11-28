# Security Specification — Configurateur Photo Scolaire

## 1. Data Invariants

1. **Master Access Gate**: Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) can interact with Firestore.
2. **Photographer Admin Isolation**: Only the bootstrapped photographer admin (`lsphotopro30@gmail.com` with `email_verified == true`) can write `/settings/studio`, read/write `/settings/private`, manage `/schools/*` and `/authorizedEmails/*`, or read `/pdfDispatches/*`.
3. **Authorized School Whitelist**: A school user can read `/settings/studio`, read/write their own `/projects/{schoolId}`, and read/create messages in `/schools/{schoolId}/messages/*` **only** if their parent `/schools/{schoolId}` document exists, has `active == true`, and matches `request.auth.token.email.lower()`. Deactivating a school revokes access synchronously.
4. **Absolute Message Immutability**: Documents in `/schools/{schoolId}/messages/{messageId}` are strictly append-only. `update` and `delete` are unconditionally denied (`if false;`) for every user, including admins.
5. **Invisible PDF Dispatch Confidentiality**: Documents in `/pdfDispatches/{dispatchId}` can be created on validation by an authorized school member (with `authorUid == request.auth.uid`), but can **only** be read/listed by the photographer admin. Updates and deletes are forbidden (`if false;`).
6. **PII Isolation**: Photographer notification email lives strictly in `/settings/private` (admin-only). School PII (`phone`, `authorizedEmail`, `accessCode`) is readable only by admin or the matching active authorized school.
7. **Temporal & Structural Integrity**: Every `createdAt` must equal `request.time` on create and remain unchanged on update. Every string and array enforces explicit size bounds, and every document ID matches `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Catalog Read**: Anonymous user attempts `get /settings/studio` → `PERMISSION_DENIED`.
2. **Unauthorized School Catalog Read**: Signed-in user whose email is NOT in `/authorizedEmails` attempts `get /settings/studio` → `PERMISSION_DENIED`.
3. **Revoked School Access**: School user whose `/schools/{schoolId}.active == false` attempts `update /projects/{schoolId}` → `PERMISSION_DENIED`.
4. **Cross-School PII Theft**: Authorized School A attempts `get /schools/schoolB` or `list /schools` without own-email filter → `PERMISSION_DENIED`.
5. **Private Notification Email Leak**: Authorized school attempts `get /settings/private` → `PERMISSION_DENIED`.
6. **Invisible Dispatch Snooping**: Authorized school attempts `get` or `list /pdfDispatches` → `PERMISSION_DENIED`.
7. **Message Modification Attack**: School or Admin attempts `update /schools/schoolA/messages/msg1` to rewrite history → `PERMISSION_DENIED`.
8. **Message Deletion Attack**: School or Admin attempts `delete /schools/schoolA/messages/msg1` → `PERMISSION_DENIED`.
9. **Sender Role Spoofing**: Authorized school attempts `create /schools/schoolA/messages/msg2` with `senderRole: "photographer"` or forged `authorUid` → `PERMISSION_DENIED`.
10. **Shadow Field Injection**: Authorized school attempts `update /projects/schoolA` adding a ghost field `isAdmin: true` → `PERMISSION_DENIED`.
11. **Email Spoofing Without Verification**: User with `email: "lsphotopro30@gmail.com"` and `email_verified: false` attempts `update /settings/studio` → `PERMISSION_DENIED`.
12. **Resource Poisoning / Invalid ID**: Authorized school attempts `create /schools/schoolA/messages/bad..id!!` or 5000-char `body` → `PERMISSION_DENIED`.
