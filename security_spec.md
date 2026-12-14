# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Integrity**: Every document in `cloudStudents`, `cloudFees`, `cloudNotices`, and `userRecords` MUST carry `ownerId == request.auth.uid` on creation, and `ownerId` is immutable after creation (`incoming().ownerId == existing().ownerId`).
2. **Privilege Isolation**: Users registering their own `/users/{userId}` document CANNOT self-assign `role: 'ADMIN'`. Only the bootstrapped administrator (`prateeksolanki514@gmail.com` with `email_verified == true`) or existing `/admins/{uid}` entries hold admin authority.
3. **PII Split Isolation**: Personal contact details (`email`, `phone`, `address`) live in `/users/{userId}/private/info` and are readable/writable strictly by `request.auth.uid == userId` or verified admins. `/users/{userId}` creation atomically requires the private doc via `existsAfter()`.
4. **Temporal & Terminal Integrity**: Every `create` enforces `createdAt == request.time && updatedAt == request.time`. Every `update` enforces `createdAt == existing().createdAt && updatedAt == request.time`. Paid fee records (`status == 'Paid'`) are terminally locked against non-admin mutations.
5. **Bounded Size & Zero Shadow Fields**: Every collection checks `keys().hasAll(...) && keys().hasOnly(...)` on `create`, `affectedKeys().hasOnly(...)` on `update`, strict `.size()` limits on all strings and bounded arrays (`tags.size() <= 10`), and `isValidId()` regex validation on path variables.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: `POST /users/{uid}` with `{ uid, displayName: "Attacker", role: "ADMIN", createdAt, updatedAt }` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: `POST /userRecords/{id}` adding extra `"isAdmin": true` ghost key -> `PERMISSION_DENIED` (`hasOnly` rejection).
3. **Email Spoof (Unverified Token)**: Request with admin email claim but `email_verified: false` -> `PERMISSION_DENIED`.
4. **PII Cross-User Read**: Signed-in user B reading `/users/{userA}/private/info` -> `PERMISSION_DENIED`.
5. **Orphaned User Without Private PII Doc**: Creating `/users/{uid}` without atomic batch creation of `/users/{uid}/private/info` -> `PERMISSION_DENIED` (`existsAfter` check).
6. **ID Poisoning Attack**: Writing document ID `"../../../etc/passwd"` or 500-char garbage ID -> `PERMISSION_DENIED` (`isValidId` rejection).
7. **Owner Spoofing on Create**: Creating `/cloudStudents/{id}` with `ownerId: "victimUid"` -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: Updating `/cloudStudents/{id}` to overwrite `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating record with client-supplied `Date` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Terminal Fee Mutation**: Non-admin attempting to edit `amount` or `status` on a `Paid` `/cloudFees/{id}` invoice -> `PERMISSION_DENIED`.
11. **Oversized Payload (Denial of Wallet)**: Sending 50,000-char string in `userRecords.content` or 15 items in `tags` -> `PERMISSION_DENIED`.
12. **Blanket List Scraping**: Non-owner listing `/cloudStudents` without matching `ownerId` -> `PERMISSION_DENIED`.
