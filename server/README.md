# Backend setup

## Phase 9 image storage

Images are stored on the local filesystem. Set `UPLOAD_DIR` to an absolute directory or a path relative to the server directory. The default is `uploads`. Keep this directory private, writable by the backend, and backed up alongside Atlas. The default directory is excluded from Git.

The API accepts static PNG, JPEG and WEBP files up to 10 MiB and 40 million pixels. It validates and decodes files before storing them under generated identifiers. Atlas contains metadata and board references only. The image API contracts and permissions are in `docs/FRONTEND_INTEGRATION_CONTRACTS.md`.

Run `npm run images:cleanup` for a dry run. After reviewing the count, `npm run images:cleanup -- --apply` removes only files without metadata and unreferenced records whose original board is gone, after a 24-hour grace period. It never removes referenced images. Staging files left by a process crash require offline review while the server is stopped. Failed deletion records can be retried through the API while their board exists.

Run the image validation tests with `npx tsx --test tests/image-validation.test.ts`. Set `RUN_LIVE_MONGO=1` when running `npm test` to exercise Atlas, real filesystem storage, backend restarts and cleanup in isolated temporary directories and databases.

## Phase 8 collaboration

Socket.IO runs on the existing HTTP server. The application session cookie and configured frontend origin are required. See `docs/FRONTEND_INTEGRATION_CONTRACTS.md` for connection, event and recovery contracts.

The room registry and write ordering are in memory and target one backend process. MongoDB transactions and operation receipts remain authoritative for persisted changes. Horizontal scaling requires additional coordination and is outside this phase.

Run `$env:RUN_LIVE_MONGO='1'; npm test` from the server directory for the live Atlas Socket.IO tests. These tests create and drop a uniquely named temporary database. Without the flag, the live tests are skipped.

## Phase 7 boards

Board, element, invitation and membership APIs are available under `/api/v1`. See `docs/FRONTEND_INTEGRATION_CONTRACTS.md` for request and response contracts. The frontend board repositories remain local until integration.

Board mutations use MongoDB transactions and require a replica set or sharded deployment. The configured Atlas deployment is used without changing its connection settings. Transactions keep revisions, element changes and operation receipts consistent.

Run `$env:RUN_LIVE_MONGO='1'; npm test` in PowerShell to run the live tests against an isolated, uniquely named temporary database on the configured deployment. The test account needs permission to create indexes and drop that temporary database. Remove the variable afterward with `Remove-Item Env:RUN_LIVE_MONGO`. The separate `TEST_MONGODB_URI` test remains optional.

The server provides authentication APIs. Google sign-in uses the backend, while email/password and board UI adapters remain local previews pending integration.

## Local setup

Install Node.js 24 and use the configured MongoDB Atlas deployment. Set `MONGODB_URI` to your Atlas connection string in the server environment.

From the server directory, run `npm ci`, copy `.env.example` to `.env`, and replace the JWT secret with a random value of at least 32 characters. Set the frontend origin and MongoDB URI for your machine. Set GOOGLE_CLIENT_ID when Google sign-in is configured.

Run `npm run dev` for development, `npm run build` and `npm start` for the compiled server. Run `npm run lint`, `npm run typecheck`, and `npm test` for checks. API tests use an in-memory account adapter. To run the MongoDB integration test, set TEST_MONGODB_URI to a dedicated local test database before running npm test. Without it, that test is skipped.

For the live authentication and backend restart checks, set `$env:RUN_LIVE_MONGO='1'` in PowerShell and run `npm test` from this directory. These checks use the configured MONGODB_URI and create and remove uniquely named temporary databases. Use a test deployment with permission to create indexes and drop those databases. Remove the environment variable afterward with `Remove-Item Env:RUN_LIVE_MONGO`.

## API

All mutation requests require the configured Origin header. JSON requests use application/json. Responses contain a user object with id, name, email and imageUrl, or an error object with code and message.

| Method | Path | Body |
| --- | --- | --- |
| GET | /api/health | none |
| POST | /api/auth/register | {"name":"Studio","email":"studio@example.com","password":"Canvas123"} |
| POST | /api/auth/login | {"email":"studio@example.com","password":"Canvas123"} |
| POST | /api/auth/logout | {} |
| GET | /api/auth/me | session cookie |
| POST | /api/auth/google | {"credential":"GOOGLE_ID_TOKEN"} |
| POST | /api/auth/google/link | {"credential":"GOOGLE_ID_TOKEN","password":"existing password"} |

The application signs its own JWT and sets an HTTP-only SameSite=Lax cookie. Production cookies require HTTPS. Logout clears the cookie. Use credentialed fetch for future integration. The server requires an exact allowed Origin on mutations to protect against browser CSRF. Configure CLIENT_ORIGIN to the actual frontend origin. Do not put session tokens in browser storage.

Google verification checks the signature, audience, issuer, expiration and verified email through the official library. Existing email collisions require explicit authenticated password reauthentication to link. Google credentials are never used as application sessions. See GOOGLE_OAUTH_SETUP.md for console setup. Never commit .env or real credentials.

## Integrated client

The client uses cookie-authenticated HTTP and Socket.IO by default. Keep `CLIENT_ORIGIN` equal to the browser origin. The Vite development proxy forwards API and socket traffic to the server. For production, proxy both paths over HTTPS and keep the local upload directory persistent.

Board preferences are stored per user. The optional image `Idempotency-Key` prevents duplicate uploads when a response is lost. The server checks the file hash before returning an existing upload.

Run the isolated browser integration tests from `client` with `npx playwright test --config playwright.live.config.ts`. The test harness uses the configured Atlas cluster, creates a uniquely named database and removes it during teardown. Keep the test ports 5011 and 5175 free.
