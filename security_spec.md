# Security Specification & Data Invariants (Rattil)

## Phase 0: Data Invariants & Trust Boundaries
1. **Private User Settings (`/users/{userId}/private/{docId}`)**:
   - Strictly isolated under `/private/` subcollection; ZERO world-readable or cross-user read/list access.
   - `userId` must match `request.auth.uid`, and `request.auth.token.email_verified == true` is required for all writes.
   - `uid` in payload must equal `request.auth.uid`.
   - `updatedAt` must equal `request.time`.

2. **Public Islamic Creator Channels (`/channels/{channelId}`)**:
   - Document ID `channelId` equals creator's `request.auth.uid` on create/update/delete (`channelId == request.auth.uid`), preventing one user from hijacking or forging another creator's channel.
   - `ownerId` is immutable after creation (`ownerId == resource.data.ownerId`) and must equal `request.auth.uid`.
   - Reads (`get`, `list`) require `resource.data.isPublic == true && resource.data.islamicVerified == true` (never blanket `allow list: if true`).
   - Authenticated signed-in users (`isEmailVerified()`) may increment/decrement `subscribersCount` by exactly `+/- 1` ONLY (`affectedKeys().hasOnly(['subscribersCount', 'updatedAt'])`), while full channel profile updates require owner check.

3. **Global IslamicTube Items (`/communityItems/{itemId}`)**:
   - Creator must be signed in with verified Google email (`request.auth.token.email_verified == true`), and `ownerId == request.auth.uid`, `channelId == request.auth.uid`.
   - Strict schema validation: `keys().hasAll(...)` and `keys().hasOnly(...)` + `.size()` caps on every string (`title <= 140`, `body <= 2000`, `mediaUrl <= 500`, `channelTitle <= 80`).
   - `mediaUrl` (if present) must start with `/uploads/` or `https://` to prevent `javascript:` XSS URI injection.
   - Tiered update: Owner can update `title`, `body`; any verified signed-in user can only toggle `likesCount` by `+/- 1`.

4. **Cross-Device Radio Sync (`/radioSync/{roomId}`)**:
   - Readable when `isPublic == true && islamicVerified == true`.
   - Signed-in verified users can publish/sync live room state with bounded strings and `speakerUid == request.auth.uid` and `updatedAt == request.time`.

## Phase 1: Adversarial "Dirty Dozen" Payloads
1. **Unauthenticated Write**: Creating `/channels/uid1` with `request.auth == null` -> DENIED.
2. **Unverified Email Write**: Writing with `request.auth.token.email_verified == false` -> DENIED.
3. **Oversized Document ID**: `get` or `create` on `/communityItems/${'a'.repeat(500)}` -> DENIED by `isValidId(itemId)` (`<= 128`).
4. **Shadow Field Injection**: Creating `/channels/uid1` with extra field `isAdmin: true` -> DENIED by `keys().hasOnly(...)`.
5. **UID Spoofing**: Creating `/communityItems/item1` with `ownerId: "victim_uid"` -> DENIED (`data.ownerId == request.auth.uid`).
6. **Privilege Escalation / Cross-Owner Edit**: User B updating `title` or `bio` on User A's `/channels/userA` -> DENIED.
7. **Likes Tampering**: User B setting `likesCount: 999999` on `/communityItems/item1` -> DENIED (`math.abs(next - prev) <= 1`).
8. **XSS Media URL Injection**: Submitting `mediaUrl: "javascript:alert(1)"` -> DENIED by regex `^(\/uploads\/|https:\/\/)`.
9. **Blanket List Abuse**: Querying `/channels` without `where('isPublic', '==', true)` and `where('islamicVerified', '==', true)` -> DENIED.
10. **PII Cross-User Snooping**: User B reading `/users/userA/private/profile` -> DENIED.
11. **Timestamp Forgery**: Submitting `createdAt: "2020-01-01T00:00:00Z"` instead of server timestamp -> DENIED (`createdAt == request.time`).
12. **DoW Exhaustion String**: Submitting 50KB `bio` or `body` string -> DENIED by `.size() <= 500` / `.size() <= 2000`.
