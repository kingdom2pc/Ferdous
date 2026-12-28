# Security Specification — Google-Account-Scoped Repair Pro

## Data Invariants
1. **Strict Google Authentication**: Every read and write operation across all collections requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Account Isolation (Master Gate)**: All application records (`tickets`, `customers`, `settings`) live strictly under `/accounts/{uid}/...` where `{uid} == request.auth.uid`. Cross-account access is unconditionally denied.
3. **Identity & Ownership Integrity**: Every document in subcollections stores `ownerId == request.auth.uid` (matching the parent `{uid}`). `ownerId`, `uid`, and `createdAt` are immutable after creation.
4. **No Shadow Fields**: Every collection enforces strict `keys().hasAll(...)` and `keys().hasOnly(...)` on create, plus `incoming().diff(existing()).affectedKeys().hasOnly(...)` on update.
5. **Path Hardening & Resource Bounds**: All single-document path IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string enforces a `.size()` limit, and every array enforces a `.size()` cap and first-element type validation.
6. **Secure List Queries**: `allow list` verifies `isVerifiedOwner(uid) && resource.data.ownerId == request.auth.uid`.
7. **Default Deny**: Top-level `match /{document=**} { allow read, write: if false; }` blocks all legacy root paths (`tickets`, `customers`, `users`, `settings`, `backups`).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Ticket Read**: `GET /accounts/userA/tickets/1001` with `auth = null`.
2. **Unverified Email Write**: `CREATE /accounts/userA/tickets/1001` with `auth = { uid: 'userA', token: { email_verified: false } }`.
3. **Cross-Account Read (PII Isolation)**: `GET /accounts/userA/customers/c1` as `userB`.
4. **Cross-Account List Scrape**: `LIST /accounts/userA/tickets` as `userB`.
5. **Owner Spoofing on Create**: `CREATE /accounts/userA/tickets/1002` as `userA` with `{ ownerId: 'userB', ... }`.
6. **Owner Tampering on Update**: `UPDATE /accounts/userA/tickets/1001` as `userA` changing `ownerId` to `'userB'`.
7. **Shadow Field Injection**: `CREATE /accounts/userA/customers/c2` as `userA` including `{ isAdmin: true }`.
8. **ID Poisoning**: `CREATE /accounts/userA/tickets/bad$id..with.spaces` with invalid path characters or `> 128` chars.
9. **Oversized Payload / Value Poisoning**: `UPDATE /accounts/userA/customers/c1` with a 10,000-char `phone` string or boolean `name`.
10. **Immutable Field Modification**: `UPDATE /accounts/userA/tickets/1001` changing `createdAt` or `id`.
11. **Unbounded Array Attack**: `CREATE /accounts/userA/tickets/1003` with `accessories` array containing 500 elements or non-string elements.
12. **Legacy Root Collection Access**: `READ/WRITE /tickets/1001` or `/users/1` or `/settings/global`.
