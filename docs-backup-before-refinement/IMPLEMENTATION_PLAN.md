# CollabCanvas Implementation Plan

## Overview
Build the collaborative whiteboard specified in PRD.md for local development. The browser owns interaction and rendering. The server owns authorization, accepted changes and persistent state.

## Stack and constraints
React, TypeScript, Vite, Tailwind CSS, React Router, Zustand, HTML5 Canvas, Lucide React and Socket.IO Client. Node.js, Express, TypeScript, Socket.IO, MongoDB Community Edition, Mongoose, JWT, bcrypt, Multer and Zod. Use npm and local filesystem image storage. No paid services, Docker, AWS, Kubernetes, Yjs or peer-to-peer synchronization.

## Architecture and principles
Use separate client and server packages. Keep UI, domain types, rendering, transport and state separate. Develop the client against replaceable mock repositories through Phase 5. Build server services independently in Phases 6–9 and connect them in Phase 10. Use world coordinates for elements and cursors. Store elements separately from boards with a unique boardId/elementId index. Server services enforce membership on every access. Keep secrets server-side.

Use operation IDs and server-assigned board revisions for accepted mutations. Serialize writes per board on the single server, persist before acknowledging or broadcasting, and record deduplication receipts with the mutation atomically where possible. For crash-safe multi-document writes, use a local single-node MongoDB replica set and transactions. Revisions detect stale edits; reject stale changes and return authoritative state. Throttle cursor traffic and never persist it. Reconnect with a fresh snapshot, retain pending operations locally and surface conflicts for user review.

## Phase 1 — Project Foundation and Design System
Objective — establish the frontend foundation.
- Initialize Vite React TypeScript and configure Tailwind, routing shell, lint and test tooling.
- Create shared UI primitives, typography, spacing, colors, focus states and responsive layout.
- Organize features, components, canvas, services and state directories.
Deliverables — runnable client and design system reference screen.
Dependencies — none.
Verify — development server loads, keyboard focus works, lint and build pass.
Checklist — [ ] configuration [ ] tokens and primitives [ ] responsive shell [ ] checks pass.

## Phase 2 — Landing Page and Authentication UI
Objective — provide entry screens using mock identity.
- Build navigation, hero, features, how it works, collaboration preview, CTA and footer.
- Build registration and login with field validation, password confirmation and remember-session UI.
- Define an auth service interface and local mock session with protected route behavior. Never store mock passwords.
Deliverables — responsive pages and mock login/logout flow.
Dependencies — Phase 1.
Verify — invalid forms show errors, valid mock login opens protected routes, refresh honors session choice.
Checklist — [ ] landing [ ] forms [ ] mock session [ ] tests.

## Phase 3 — Dashboard and Board Management UI
Objective — manage local mock boards.
- Build sidebar, profile, recent, owned and shared sections with cards showing title, owner, dates and participants.
- Add create, rename, delete confirmation, duplicate, search and filtering through a mock board repository.
- Enforce mock role visibility in UI and expose empty and error states.
Deliverables — dashboard and board navigation.
Dependencies — Phase 2.
Verify — CRUD updates lists, search filters results, viewers cannot manage boards.
Checklist — [ ] dashboard [ ] board actions [ ] search [ ] tests.

## Phase 4 — Whiteboard Canvas and Drawing Engine
Objective — implement interactive local editing.
- Render world-space elements with device-pixel-ratio scaling and requestAnimationFrame invalidation. Implement cursor-centered zoom, pan, grid, optional snap, fit and reset.
- Add selection, multi-select, move, resize, supported rotation, duplicate and delete. Support pen, highlighter, precise stroke erasure, rectangle, circle, ellipse, triangle, line, arrow, diamond and polygon.
- Add editable text and sticky notes with contextual styling. Use accessible DOM controls and text editing overlays.
Deliverables — reusable renderer, hit testing, tools and contextual panel.
Dependencies — Phase 3.
Verify — coordinate transforms round-trip, hit tests respect geometry, edits survive tool changes, drawing stays responsive with 1,000 simple objects.
Checklist — [ ] viewport [ ] tools [ ] manipulation [ ] tests.

## Phase 5 — Collaboration UI and Frontend Completion
Objective — complete the mock-driven experience.
- Preview and place local image files with aspect-ratio preservation and size/type feedback.
- Simulate participant cursors, avatars, presence, sharing links and role controls. Mark simulated behavior clearly.
- Implement per-user undo/redo for local commands, excluding remote edits. Invalidate commands when their target changes externally.
- Persist local board documents with IndexedDB, handle storage errors and test responsive flows.
Deliverables — complete frontend with mock adapters and documented integration contracts.
Dependencies — Phase 4.
Verify — reload restores boards, image placement preserves ratio, undo/redo restores local changes and simulated remote changes remain intact.
Checklist — [ ] images [ ] presence and sharing [ ] history [ ] persistence [ ] frontend checks.

## Phase 6 — Backend Foundation and Authentication APIs
Objective — establish the server and authenticated identity.
- Configure Express TypeScript, environment validation, MongoDB connection and Mongoose user model with unique normalized email.
- Implement register, login, logout and me endpoints with Zod, bcrypt and signed expiring JWTs.
- Add authentication middleware, CORS, rate limits, centralized errors and health endpoint. Use secure HTTP-only cookies in production; configure local HTTP cookies for development and protect state-changing requests against CSRF.
Deliverables — independently testable auth API and environment template.
Dependencies — frontend contract from Phase 5.
Verify — duplicate registration, invalid credentials and expired tokens fail safely; valid sessions pass protected routes.
Checklist — [ ] server [ ] database [ ] auth [ ] security tests.

## Phase 7 — Board Management and Persistence APIs
Objective — persist authorized boards and elements.
- Implement board and element schemas, ownership, membership, CRUD, duplication and bulk operations.
- Implement hashed expiring invitation tokens, acceptance, revocation and member role management. Only owners manage members.
- Validate board association, element geometry and payload sizes. Return snapshots with revision and apply shared mutation services to HTTP and sockets.
Deliverables — documented board, element and invitation endpoints.
Dependencies — Phase 6.
Verify — private IDs cannot grant access, viewers cannot mutate, invitations expire or revoke, and data survives restart.
Checklist — [ ] schemas [ ] APIs [ ] permissions [ ] persistence tests.

## Phase 8 — Socket.IO Real-Time Collaboration
Objective — synchronize authorized clients.
- Authenticate socket handshake, authorize room joins and recheck access on mutations. Remove revoked members from rooms.
- Implement PRD events with validated envelopes containing board ID, operation ID, element ID where applicable, type and server revision. Derive user ID from authenticated session.
- Broadcast committed mutations to the room, acknowledge duplicates without reapplying, throttle cursors and clean up presence on disconnect.
- Support reconnect snapshots and stale revision rejection. Keep pending operations until acknowledged and expose unresolved conflicts.
Deliverables — room service, event contracts and integration tests.
Dependencies — Phase 7.
Verify — two clients see committed edits and presence; unauthorized joins and duplicate writes fail safely; reconnect restores state.
Checklist — [ ] rooms [ ] mutations [ ] presence [ ] recovery tests.

## Phase 9 — Image Upload and Supporting Backend Features
Objective — complete supporting services.
- Configure Multer size limits and validate actual file signatures and decodability for PNG, JPEG and WEBP. Generate storage names and store metadata in MongoDB.
- Implement storage abstraction and authorized upload, read and delete routes. Prevent deleting files referenced by other boards; clean up orphaned uploads safely.
- Record optional low-frequency activity, profile persistence queries and optimize bounded payloads and indexes.
Deliverables — local storage adapter, image APIs and backend verification.
Dependencies — Phase 8.
Verify — oversized, disguised and unauthorized uploads fail; valid files remain available after restart.
Checklist — [ ] storage [ ] validation [ ] metadata [ ] backend security and tests.

## Phase 10 — Complete Integration, Testing and Final Verification
Objective — ship the integrated local application.
- Replace mock adapters with authenticated APIs and Socket.IO. Connect image preview/upload, board persistence and permission state.
- Implement pending-operation persistence, acknowledgements, reconnect reconciliation and actionable conflict messages.
- Test two independent browser sessions for simultaneous drawing, movement, deletion, cursors, permissions, revocation and reconnect.
- Run frontend/backend tests, lint and production builds. Check upload validation, authorization, secrets, accessibility and responsive layouts. Measure local event latency against the 200 ms target.
- Fix defects and update README with setup, environment, MongoDB replica-set initialization and verification instructions.
Deliverables — integrated application, test evidence and setup guide.
Dependencies — Phases 1–9.
Verify — all PRD success criteria pass, builds and tests pass, no critical console errors or unauthorized mutations.
Checklist — [ ] integration [ ] browser tests [ ] security [ ] builds [ ] README.

## Phase control
Complete each checklist with evidence and known issues. Obtain explicit user approval before starting the next phase. No implementation begins from this planning document alone.
