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
