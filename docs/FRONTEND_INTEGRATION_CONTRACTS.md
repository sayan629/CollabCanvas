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
