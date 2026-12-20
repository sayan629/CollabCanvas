# Codex Master Instructions

## Context and authority
Read PRD.md and IMPLEMENTATION_PLAN.md before work. PRD.md is the product source of truth. Preserve user changes. Report contradictions and unresolved requirements.

## Architecture and restrictions
Use React, TypeScript, Vite, Tailwind, React Router, Zustand, HTML5 Canvas, Lucide React and Socket.IO Client. Use Node.js, Express, TypeScript, Socket.IO, MongoDB Community, Mongoose, JWT, bcrypt, Multer and Zod on the server. Use npm and local filesystem image storage. No paid services, Docker, AWS, Kubernetes, Yjs, WebRTC or P2P. Justify any additional dependency.

## Structure and naming
Use client/src with app, components, features, canvas, services, store and types. Use server/src with config, models, routes, middleware, services, sockets and storage. Keep tests near features or in dedicated test directories. Use PascalCase for React components and types, camelCase for functions and variables, and descriptive file names. Keep modules focused and avoid duplicated validation.

## Frontend
Use typed components and accessible semantic controls with visible focus. Maintain responsive layouts and shared design tokens. Keep transport behind service interfaces. Use mock adapters and local state in Phases 1–5. Keep canvas world coordinates independent of viewport and device pixels. Clean up listeners, animation frames and subscriptions. Display errors and connection status.

## Backend and database
Validate inputs with Zod and enforce authorization in shared services on every sensitive request. Use Mongoose schemas, indexes and explicit projections. Store image metadata and references only. Use local MongoDB transactions for atomic mutation receipts and revisions. Bound payloads and avoid unbounded queries. Never expose secrets or password hashes.

## Authentication and security
Hash passwords with bcrypt. Validate expiring JWTs and use HTTP-only cookies with appropriate SameSite and secure settings. Protect mutations against CSRF, restrict CORS, rate-limit authentication and uploads, and validate file signatures and size. Hash invitation tokens and enforce expiry and revocation. Derive identity from verified sessions. Sanitize text and return safe errors.

## Socket.IO
Authenticate handshakes and authorize room joins. Recheck permissions on mutations and remove revoked users. Use operation IDs, acknowledgements and server revisions. Share mutation services with HTTP routes. Broadcast only committed changes to authorized rooms. Throttle cursors and keep presence ephemeral. Reconnect with a snapshot and reconcile pending operations, exposing conflicts.

## Errors and testing
Use centralized typed errors with safe client messages and server-side diagnostics. Test success, invalid input, authorization, persistence and recovery. Test canvas transforms, tools, responsive UI and undo. Verify two independent browser sessions in Phase 10. Run relevant tests, lint and builds for each phase. Record failures honestly.

## Git
Inspect status before editing. Preserve unrelated work. Never commit secrets, uploads or local databases. Do not commit or push without user authorization.

## Phase execution
Read the current phase and its checklist. Implement only the explicitly approved phase. Never silently skip requirements or move to another phase without explicit user approval. Report blockers and incomplete checks. Update evidence and request approval before continuing.

## Completion report
State phase, changes, tests and results, remaining issues, and next phase awaiting approval.
