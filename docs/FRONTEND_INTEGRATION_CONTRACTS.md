# Frontend integration contracts (Phase 5 preview)

## Phase 6 authentication API

The server exposes `/api/auth/register`, `/login`, `/logout`, `/me`, `/google` and `/google/link` under the authentication prefix. Responses use `{ user }` for authenticated profiles and `{ error: { code, message } }` for failures. Browser requests must include credentials and mutations must originate from the configured `CLIENT_ORIGIN`. Google linking requires an existing session and password reauthentication. Phase 10 will connect the frontend to these endpoints. See `server/README.md` for setup and payloads.

The current frontend uses local adapters. They produce **simulated** collaboration and persist documents in this browser. Later server and Socket.IO work should replace adapters without changing workspace controls.

## Identity and scope

Every adapter operation is scoped by `userId` and `boardId`. Canvas objects use stable `element.id`; image objects additionally use `assetId`. Local history commands have `id`, `origin`, `changes`, and `targetIds`. Remote operations must carry an operation ID, actor ID, board ID, target ID where applicable, and an authoritative board revision once the backend exists. The frontend's role labels (`owner`, `editor`, `viewer`) are presentation hints; future services must authorize every sensitive operation.

## Document and image persistence

`BoardDocumentRepository` in `client/src/canvas/indexedStorage.ts` owns `load`, `save`, `putImage`, and `getImage`. Documents and image blobs live in separate IndexedDB stores keyed by user and board. The existing localStorage canvas data is validated and copied to IndexedDB on first load, then verified; it remains as a recovery copy. Board metadata stays in the Phase 3 board repository. Image objects contain metadata and `assetId`, never a temporary blob URL or binary. The preview accepts decoded PNG, JPEG, and WEBP files up to the PRD's 10 MB limit (`MAX_IMAGE_BYTES`). A backend adapter should replace IndexedDB methods with authorized document and image APIs, retain error semantics, and return only committed data.

## Collaboration and sharing

`CollaborationAdapter` in `client/src/canvas/collaboration.ts` provides a snapshot, subscription, typed event subscription, deterministic presence/cursor advance, mock invitations, role changes, removal, notifications, and read state. Its event categories are `participant.joined`, `participant.left`, `participant.role`, `participant.presence`, `cursor.moved`, and `object.changed`. All envelopes carry `boardId`, `actorId`, and `operationId`; cursor events carry world-space `x`/`y`, presence and role events carry their new values, and mock object-change events carry `targetId`, `deltaX`, and `deltaY`. Future server events should update the adapter; cursors remain ephemeral and must not be persisted. Sharing links and invitations in Phase 5 are demonstrations and grant no access. Participant management is allowed only when the local board role is Owner.

## History and conflict behavior

`commit(history, document, 'local')` records a local command with per-object before/after values. `applyRemote` changes the visible document without adding a local command and removes commands whose targets changed remotely. Undo/redo patches only command targets, preserving unrelated remote objects. A future network adapter must apply acknowledged, authorized remote edits through this path, reject stale operations by board revision, and surface conflicts rather than overwrite newer state.

## Errors and replacement points

Adapters reject on unavailable storage, failed transactions, invalid documents, missing or corrupted image blobs, and invalid mock participant operations. The workspace reports load/save and missing-image errors. Phase 6–10 work should provide server authentication, board authorization, document revisions, upload validation, transport reconnection, and durable notifications at these boundaries. No real network transport is implemented in Phase 5.
# Phase 7 board API

Board endpoints use the existing HTTP-only session cookie and the `/api/v1` prefix. Mutations require the configured `Origin`. The board UI continues to use its local repositories until integration.

| Method | Path | Request or response |
| --- | --- | --- |
| GET | /boards | Query `q`, `scope=all\|owned\|shared`, `page`, `limit`; returns `{ boards, page, limit, total }` |
| POST | /boards | `{ title, description?, background? }`; returns `{ board }` |
| GET | /boards/:boardId | Returns `{ board }` |
| PATCH | /boards/:boardId | Any of `title, description, background`; returns `{ board }` |
| DELETE | /boards/:boardId | Returns `{ success }` |
| POST | /boards/:boardId/duplicate | Empty body; returns `{ board }` for the copy |
| GET | /boards/:boardId/elements | Returns `{ revision, elements }` |
| POST | /boards/:boardId/elements | `{ operationId, revision, element: { id, data } }` |
| PATCH | /boards/:boardId/elements/:elementId | `{ operationId, revision, changes }` |
| DELETE | /boards/:boardId/elements/:elementId | `{ operationId, revision }` |
| POST | /boards/:boardId/elements/bulk | `{ operationId, revision, operations }` |
| POST | /boards/:boardId/invitations | `{ role, expiresInHours? }`; returns `{ invitation: { id, token, role, expiresAt } }` |
| GET | /invitations/:token | Returns `{ invitation: { title, role, expiresAt } }` |
| POST | /invitations/:token/accept | Empty body; returns `{ board }` |
| DELETE | /boards/:boardId/invitations/:invitationId | Returns `{ success }` |
| PATCH | /boards/:boardId/members/:userId | `{ role }`; returns `{ board }` |
| DELETE | /boards/:boardId/members/:userId | Returns `{ board }` |

Board responses contain `id, title, description, ownerId, visibility, background, role, members, revision, createdAt, updatedAt`. Ownership is derived from the session. Visibility is private and invitation tokens grant membership to authenticated users. Members contain `userId, role, joinedAt`. Only owners manage members, invitations, board settings and deletion. Owners and editors can edit elements and duplicate boards. Viewers can read snapshots and list shared boards. Unrelated users receive 404 for private boards.

Element responses contain `id, data, createdBy, updatedBy`. Data follows the canvas fields `type, x, y, w, h, stroke, fill, width, fontSize, opacity, rotation`, with type-specific `shape, points, text` or image metadata. The type names are `stroke, shape, text, sticky, image`. Image asset validation and upload belong to Phase 9. Bulk operations are `{ type: 'create', element: { id, data } }`, `{ type: 'update', elementId, changes }` or `{ type: 'delete', elementId }`. A batch contains 1–100 operations.

Element mutations return `{ revision, duplicate }`. Send the latest snapshot revision and a unique operation ID. Repeating the same operation ID and payload as the same authorized actor returns the recorded revision. A reused ID with different content or a stale revision returns 409. Fetch a fresh snapshot to resolve conflicts. Board changes, invitations, membership changes and duplication also advance the source board revision. Duplication copies elements into a new private board owned by the caller.

Errors use `{ error: { code, message } }`. Invalid inputs return 400, missing sessions 401, insufficient roles 403, inaccessible or missing resources 404, conflicts 409 and oversized bodies 413. Unexpected database errors return 500. Invitation tokens are returned once at creation, stored only as hashes, and expire or can be revoked. Treat tokens as secrets.

## Phase 8 Socket.IO

Connect to the same backend HTTP server using Socket.IO with `withCredentials: true`. The browser must have the application session cookie from authentication. Configure the backend `CLIENT_ORIGIN` to the exact frontend origin. Use HTTPS with secure cookies outside local development. The server verifies the cookie during the handshake and disconnects at session expiry. No client-supplied user ID is accepted.

The frontend collaboration adapter remains simulated until Phase 10. These contracts describe the backend for that integration.

### Client events

Every event accepts a payload and an acknowledgement callback. Successful acknowledgements use `{ ok: true, data }`. Failures use `{ ok: false, error: { code, message } }`. Without a callback, failures emit `error`.

| Event | Payload |
| --- | --- |
| `board:join`, `board:leave` | `{ boardId }` |
| `cursor:move` | `{ boardId, x, y }` in canvas coordinates |
| `user:activity` | `{ boardId, presence: 'online' or 'idle' }` |
| `element:create` | `{ boardId, type: 'create', operationId, revision, element: { id, data } }` |
| `element:update` | `{ boardId, type: 'update', operationId, revision, elementId, changes }` |
| `element:delete` | `{ boardId, type: 'delete', operationId, revision, elementId }` |
| `element:batch-update` | `{ boardId, type: 'bulk', operationId, revision, operations }` |
| `board:sync:request` | `{ boardId, pendingOperationIds?: string[] }` |
| `board:sync:ack` | `{ boardId, revision }` |

Join before sending board events. Join returns `{ boardId, role }`. Drawing payloads use the Phase 7 element schema and bulk operation format. Move an object through an update to its coordinates. Mutation acknowledgements return `{ revision, duplicate }`. A committed retry with the same operation ID and payload returns `duplicate: true` without another broadcast.

### Server events

| Event | Payload |
| --- | --- |
| `connection:status` | `{ status: 'connected' }`; use Socket.IO disconnect and reconnect events for connection loss |
| `user:joined` | `{ boardId, user: { userId, name, role, presence } }` |
| `user:left` | `{ boardId, userId, reason }` |
| `users:updated` | `{ boardId, users: [{ userId, name, role, presence }] }` |
| `cursor:updated` | `{ boardId, userId, x, y }` |
| `element:created`, `element:updated`, `element:deleted` | `{ boardId, actorId, operationId, revision, operation, operationIndex, operationCount }` |
| `board:sync:response` | `{ boardId, revision, elements, operations }` |
| `board:sync:required` | `{ boardId, reason: 'conflict' or 'board-changed' or 'access-revoked' }` |
| `error` | `{ code, message }` when no acknowledgement was supplied |

The `operation` follows the Phase 7 bulk format. All operations in a batch share one revision and are indexed from zero. Committed mutations are delivered to all joined clients, including the sender. HTTP mutations use the same delivery path. Deduplicate by operation ID and apply a complete batch before advancing the local revision.

Cursor updates are limited to one per 100 ms per connection and never persisted. Presence is aggregated by user across connections. Leaving or disconnecting removes the participant when their last connection closes. Removing a member or deleting the board sends `access-revoked` and removes affected connections from the room. Role changes update presence and require a fresh snapshot.

After reconnecting, authenticate again, rejoin and request a snapshot. The response and acknowledgement include each requested operation ID with `status: 'committed'` and its revision, or `status: 'unknown'` when no receipt exists for this user. Keep unknown operations pending until resolved. A stale revision returns `CONFLICT` and triggers `board:sync:required`. Reconcile against the snapshot and surface unresolved conflicts. The server does not automatically merge conflicting edits. Use acknowledgement timeouts and retain pending operations after disconnect. Logout disconnects sockets using that session.

For example, a successful update acknowledgement is `{ ok: true, data: { revision: 4, duplicate: false } }`. A stale update returns `{ ok: false, error: { code: 'CONFLICT', message: 'Board revision is stale. Fetch a new snapshot.' } }`.

An update request can be sent as `socket.emit('element:update', { boardId, type: 'update', operationId, revision, elementId, changes: { x: 120, y: 80 } }, onAck)`.

## Phase 9 images

All image routes use the existing session cookie and the `/api/v1` prefix. Mutations require the configured `Origin`. The board UI still uses local image storage until Phase 10.

| Method | Path | Contract |
| --- | --- | --- |
| POST | /uploads/images?boardId=ID | Multipart form with one `file` field. Returns 201 and `{ image }`. |
| GET | /uploads/images/:imageId?boardId=ID | Returns the validated image bytes with their MIME type. |
| DELETE | /uploads/images/:imageId?boardId=ID | Returns `{ success: true }` when an unreferenced image is deleted. |

The image response contains `id, boardId, uploadedBy, name, mimeType, size, width, height, createdAt`. Use `id` as the canvas image element's `assetId` and the returned dimensions as `intrinsicWidth` and `intrinsicHeight`. Storage identifiers and paths remain private.

PNG, JPEG and WEBP are accepted up to 10 MiB (10,485,760 bytes). The server checks the extension, MIME type, signature, complete file structure and decoded image. Static images are limited to 40 million pixels. Animated images are rejected.

Owners and Editors can upload. Viewers can read images associated with their boards. A copied board can read images it references. Deletion requires the original board's Owner or the uploading Editor, and no board may still reference the image. An image in use returns 409. Invalid files and IDs return 400, missing authentication 401, insufficient permission 403, inaccessible resources 404, oversized requests 413 and rate limits 429. Unexpected storage or database errors return 500.

Phase 10 should upload the file before placing the image element, fetch image bytes with credentials, and retain the returned asset ID. Remove all board references before requesting deletion. Handle a failed placement by offering deletion of the unused upload.

## Phase 10 integration

The application now uses the HTTP and Socket.IO contracts below by default. Earlier preview adapter descriptions document the legacy test fixtures.

The client restores the cookie session through `GET /api/auth/me`. Login accepts an optional `remember` boolean. When false, the server issues a browser-session cookie. No application token is stored in browser storage.

Board responses include the owner and member display names, a per-user `favorite` flag and `openedAt`. Use `PATCH /api/v1/boards/:boardId/preference` with `{ favorite: boolean }` or `{ opened: true }` to update these preferences.

Image uploads accept an optional UUID in the `Idempotency-Key` header. Retrying the same file with the same key returns the original asset. Reusing the key for different bytes returns 409.

The client applies complete ordered mutation batches, requests snapshots after revision gaps and tracks pending operations until their receipts are confirmed. Pending edits are retained in tab session storage. Conflicts require explicit resolution. Cursor positions remain ephemeral.

Live browser verification uses `npx playwright test --config playwright.live.config.ts` from `client`. It requires the server's Atlas configuration and creates a separate temporary database. See the README for measured results and limitations.
