# CollabCanvas

CollabCanvas is a real-time collaborative whiteboard for creating, sharing and editing visual boards.

## Features

- Email and password accounts, Google sign-in and cookie sessions
- Private boards, favorites, search, sharing and role management
- Pen, highlighter, shapes, text, sticky notes and image placement
- Selection, rotation, resizing, keyboard editing, undo and redo
- Live participants, cursors, synchronized edits and reconnect recovery
- Light and dark themes, responsive layouts and reduced motion support

## Architecture

The React and TypeScript client uses Vite, Tailwind CSS 4, Zustand, React Router, Motion and Lucide. The Node.js and Express TypeScript server uses Mongoose with MongoDB Atlas and Socket.IO.

The server authorizes HTTP and socket operations. It issues HTTP-only session cookies after authentication. Mutations require the configured browser origin. Board revisions and operation IDs protect against stale writes and duplicate submissions. The client recovers from authoritative snapshots and retains pending changes in the current tab until acknowledged or explicitly resolved.

Image bytes live in the server's managed local upload directory. Atlas stores metadata and references. Protected image requests use the session cookie.

## Local setup

Use a current Node.js release compatible with the installed packages and an Atlas database with a network access rule for your development IP. No local MongoDB installation is required.

Copy the examples from the project root.

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env
```

Set `MONGODB_URI` to your Atlas connection string and `JWT_SECRET` to a random secret of at least 32 characters in `server/.env`. Keep this file private. Set `CLIENT_ORIGIN=http://localhost:5173`, `PORT=5000` and `UPLOAD_DIR=uploads` for the default development setup. `JWT_EXPIRES_SECONDS` controls session lifetime.

For Google sign-in, create a Google OAuth web client and add the exact frontend origin to its authorized JavaScript origins. Set the same public client ID in `GOOGLE_CLIENT_ID` on the server and `VITE_GOOGLE_CLIENT_ID` on the client. This GIS credential flow does not require a client secret. See [Google setup](GOOGLE_OAUTH_SETUP.md).

The Vite development server proxies API and Socket.IO requests to port 5000. `VITE_API_ORIGIN` is optional for a separately hosted API. `VITE_DEV_API_TARGET` can override the development proxy target. Never put secrets in Vite variables.

Run the server and client in separate terminals.

```powershell
cd server
npm ci
npm run dev
```

```powershell
cd client
npm ci
npm run dev
```

Open http://localhost:5173. Sign in to create a board. Board owners can create invitation links from Share. Recipients sign in and accept the invitation.

## Checks

From `server` run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Set `RUN_LIVE_MONGO=1` in PowerShell before `npm test` to exercise isolated Atlas integration tests. The optional repository test uses `TEST_MONGODB_URI`.

From `client` run `npm run lint`, `npm test` and `npm run build`. The existing Playwright suite uses isolated legacy fixtures. To test the real API, two browser sessions and Atlas, run `npx playwright test --config playwright.live.config.ts`. The live harness creates a uniquely named test database and temporary upload directory. Microsoft Edge is used by the browser tests. The Google UI test uses a mocked GIS callback when `TEST_GOOGLE_UI=1`.

## Production builds

Run `npm run build` in both directories and `npm start` in `server` with production environment settings. Serve `client/dist` with a web server that supports SPA fallback and proxies `/api` and `/socket.io` to the Node server. Configure HTTPS, the exact public `CLIENT_ORIGIN`, and secure cookies. Keep the upload directory persistent and backed up alongside Atlas. Use the same public origin for the client and API where possible.

## Limitations

The local image storage and room locks assume one backend instance. Multi-instance deployment needs shared storage and coordinated room events. Pending edits are retained in tab session storage, which may be lost if the tab is closed. The browser warns before leaving with pending edits. Conflicts require an explicit choice to apply or discard local changes. Real Google sign-in requires a configured Google client and a legitimate Google account.

See [integration contracts](docs/FRONTEND_INTEGRATION_CONTRACTS.md) and the [server guide](server/README.md) for API and storage details.

## Phase 10 measurements

A local Windows Edge run against the configured Atlas cluster used two independent browser contexts and a separate pair of Socket.IO clients. The following are individual observations, including browser automation overhead where applicable.

| Measurement | Observed |
| --- | --- |
| Board open to connected | 1,582 ms |
| Forced disconnect to recovered UI | 2,442 ms |
| Mutation acknowledgement | 419 ms |
| Sender to second socket | 420 ms |
| Server broadcast to second socket | 0 ms at 1 ms clock resolution |
| Image upload through UI | 436 ms |
| Protected image retrieval | 259 ms |
| 1,000-object board open | 2,025 ms |
| Idle animation frame median with 1,000 objects | 16.7 ms |

The 200 ms end-to-end mutation target remains unmet in this sample. The server's measured transaction work was 110–344 ms and commit took 52–70 ms in the sampled collaboration operations. Atlas round trips dominate the observed acknowledgement. The server combines authorization and revision advancement, batches consecutive creates and avoids database reads for cursor movements. The client applies ordered remote batches and uses acknowledged operations without refetching the entire board. Results vary with network and cluster location. The idle frame measurement is not a sustained drawing frame-rate guarantee.
