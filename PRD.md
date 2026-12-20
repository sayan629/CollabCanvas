# CollabCanvas
## Product Requirements Document (PRD)

**Version:** 1.0  
**Project Name:** CollabCanvas  
**Product Type:** Real-Time Collaborative Whiteboard  
**Architecture:** MERN Stack + Socket.IO  
**Development Environment:** Local Development  
**Status:** Approved for Planning

---

# 1. Project Overview

## 1.1 Introduction

CollabCanvas is a real-time collaborative digital whiteboard application that allows multiple users to work together on a shared infinite canvas.

Users can create boards, invite collaborators through room links, draw shapes, write text, upload images, add sticky notes, and see other participants' activities instantly.

The application uses WebSockets through Socket.IO to synchronize drawing operations, object modifications, cursor movements, and other collaborative activities between users connected to the same board.

The platform aims to provide an intuitive and responsive collaborative workspace suitable for brainstorming, education, team discussions, planning, diagram creation, and creative collaboration.

## 1.2 Vision

Build a modern, responsive, and feature-rich collaborative whiteboard that makes remote brainstorming and visual communication simple.

## 1.3 Core Objectives

- Enable multiple users to collaborate on one canvas simultaneously.
- Synchronize drawing operations in real time.
- Display live collaborator cursors and presence.
- Support multiple drawing tools and visual elements.
- Allow image uploads and positioning.
- Provide room-based collaboration.
- Automatically save board changes.
- Maintain board state after refreshing or reconnecting.
- Provide a smooth experience across desktop, tablet, and mobile devices.

## 1.4 Target Users

1. Students collaborating on academic projects.
2. Teachers conducting interactive lessons.
3. Developers planning application architecture.
4. Designers brainstorming visual concepts.
5. Remote teams conducting collaborative meetings.
6. Individuals creating diagrams and personal notes.

---

# 2. Technology Stack

## 2.1 Frontend

- React.js
- TypeScript
- Vite
- Tailwind CSS
- React Router DOM
- Zustand for client-side state management
- HTML5 Canvas API for rendering
- Socket.IO Client
- Lucide React for icons

## 2.2 Backend

- Node.js
- Express.js
- TypeScript
- Socket.IO
- MongoDB
- Mongoose
- JWT Authentication
- bcrypt for password hashing
- Multer for image uploads
- Zod for request validation

## 2.3 Database

MongoDB will store:

- User information
- Board information
- Board membership
- Board elements
- Board metadata
- Activity history where applicable

## 2.4 Real-Time Communication

Socket.IO will manage:

- Room creation and joining
- User presence
- Live cursor tracking
- Drawing synchronization
- Element creation and modification
- Element deletion
- Image placement updates
- Board synchronization
- Reconnection handling

## 2.5 Development Tools

- Visual Studio Code
- Git and GitHub
- Postman
- MongoDB Community Server or MongoDB Atlas free tier
- npm
- Browser developer tools

The core application must not depend on paid APIs or paid services during local development.

---

# 3. System Architecture

## 3.1 Architecture Overview

CollabCanvas follows a client-server architecture using the MERN stack.

### Frontend Layer

React handles:

- User interface
- Canvas rendering
- Drawing tools
- User interactions
- Local board state
- Socket.IO client communication

### Backend Layer

Node.js and Express handle:

- Authentication
- Authorization
- Board management
- Image uploads
- API requests
- Board persistence

### Real-Time Layer

Socket.IO handles:

- Collaborative rooms
- Live drawing events
- Cursor events
- Presence updates
- Element synchronization
- Reconnection events

### Database Layer

MongoDB stores persistent application data and board information.

## 3.2 Communication Flow

1. A user creates or opens a board.
2. The frontend establishes a Socket.IO connection.
3. The user joins the corresponding board room.
4. The backend verifies access permissions.
5. The server sends the current board state.
6. Users perform drawing operations.
7. Socket.IO distributes the operations to other room participants.
8. The backend persists relevant changes.
9. Other users render the updated board.

## 3.3 Architecture Diagram

Browser A and Browser B connect to the same Node.js server.

Both communicate through Socket.IO rooms.

The server manages synchronization and MongoDB persistence.

MongoDB remains the persistent source of board data.

---

# 4. User Roles and Permissions

## 4.1 Guest User

A guest can:

- Join a board using an invitation link.
- View board content.
- See other participants' cursors.
- Collaborate if editing permission is granted.

Guest identity may be temporary and must not automatically receive owner permissions.

## 4.2 Registered User

A registered user can:

- Create an account.
- Log in and log out.
- Create boards.
- Join shared boards.
- Edit boards according to permissions.
- Upload images.
- Manage personal boards.
- Access previously created boards.

## 4.3 Board Owner

A board owner can:

- Edit the board.
- Invite collaborators.
- Change member permissions.
- Remove collaborators.
- Rename the board.
- Delete the board.
- Clear board contents.
- Manage board settings.

## 4.4 Editor

An editor can:

- Draw and edit elements.
- Add text and sticky notes.
- Upload images.
- Move and resize objects.
- Delete permitted elements.

## 4.5 Viewer

A viewer can:

- View board content.
- See collaborator cursors.
- Navigate the canvas.
- Cannot modify board elements.

---

# 5. Functional Requirements

## 5.1 Authentication

The application must provide:

- User registration.
- User login.
- User logout.
- JWT-based authentication.
- Protected routes.
- Persistent login sessions.
- Password hashing.
- User profile information.
- Authentication error handling.

## 5.2 Dashboard

The dashboard must provide:

- Welcome section.
- Create New Board button.
- Recent boards.
- My Boards section.
- Shared With Me section.
- Board search.
- Board creation date.
- Last updated information.
- Board deletion.
- Board renaming.

Each board card should display its title, owner, last modified date, and collaborator information.

## 5.3 Board Management

Users must be able to:

- Create a new board.
- Open an existing board.
- Rename a board.
- Delete a board.
- Duplicate a board.
- Share a board.
- Join a board through an invitation link.

Each board must have a unique identifier.

Board access must be validated on the backend.

## 5.4 Infinite Canvas

The primary workspace must provide an infinite-style canvas.

Required capabilities:

- Horizontal and vertical navigation.
- Zoom in and zoom out.
- Mouse-wheel zoom.
- Trackpad navigation.
- Pan using mouse dragging.
- Fit content to screen.
- Reset zoom.
- Grid background.
- Optional grid snapping.
- Canvas coordinate transformation.

The rendering implementation must support smooth interactions with multiple objects.

## 5.5 Drawing Tools

The following tools must be available:

### Selection Tool
- Select individual elements.
- Select multiple elements.
- Move elements.
- Resize elements.
- Rotate supported elements.
- Duplicate selected elements.
- Delete selected elements.

### Pen Tool
- Freehand drawing.
- Adjustable stroke width.
- Color selection.
- Smooth stroke rendering.

### Highlighter
- Semi-transparent strokes.
- Adjustable thickness.
- Color selection.

### Eraser
- Remove drawing strokes.
- Delete selected objects.
- Support precise element removal.

### Shapes
Support:

- Rectangle
- Circle
- Ellipse
- Triangle
- Line
- Arrow
- Diamond
- Polygon

Shape properties must include fill color, border color, and stroke width where applicable.

### Text Tool
- Add text.
- Edit text.
- Change font size.
- Change text color.
- Change alignment.
- Move and resize text elements.

### Sticky Notes
- Create sticky notes.
- Edit note content.
- Change note color.
- Resize notes.
- Move notes.
- Delete notes.

## 5.6 Image Upload and Placement

Users must be able to:

- Upload images from their devices.
- Preview images before placement.
- Place images anywhere on the board.
- Move uploaded images.
- Resize images.
- Delete images.
- Maintain image aspect ratio.
- Synchronize image placement with other users.

Supported formats:

- PNG
- JPG
- JPEG
- WEBP

Upload validation:

- Maximum file size: 10 MB.
- Validate file MIME type.
- Reject unsupported formats.
- Prevent unsafe file uploads.

Images must be stored using a backend storage abstraction. Local filesystem storage is sufficient for initial development.

The database should store image metadata and storage references rather than large binary files.

## 5.7 Real-Time Collaboration

This is the primary feature of CollabCanvas.

Multiple users must be able to collaborate on one board simultaneously.

Required functionality:

- Real-time drawing synchronization.
- Real-time object creation.
- Real-time object movement.
- Real-time resizing.
- Real-time deletion.
- Real-time text updates.
- Real-time sticky note updates.
- Real-time image placement.
- Live cursor movement.
- User join notifications.
- User leave notifications.
- Participant count.
- Connection status.

Every collaborative operation must include:

- Board ID.
- User ID.
- Operation ID.
- Element ID where applicable.
- Operation type.
- Timestamp or ordering metadata.

The backend must validate board membership and editing permissions before accepting modifications.

## 5.8 Live Cursors and Presence

Each connected participant should have:

- A unique cursor color.
- Display name.
- Cursor position.
- Online status.

The application should display:

- Other users' cursor positions.
- Collaborator names.
- Current participant count.
- Join and leave notifications.

Cursor updates should be throttled or rate-limited to prevent unnecessary network traffic.

Cursor positions should not be persisted permanently in MongoDB.

## 5.9 Room-Based Collaboration

Every board represents a collaboration room.

Socket.IO rooms will isolate board communication.

Example:

board:board_123

Only authorized participants can join the corresponding room.

A user must not receive events from unauthorized boards.

## 5.10 Board Persistence

Board changes must survive:

- Browser refresh.
- Temporary disconnection.
- User logout.
- Server restart.

The backend must persist board elements and relevant metadata.

The system should use debounced or batched persistence rather than writing every cursor movement to the database.

A board synchronization process should restore the latest persisted state when a user reconnects.

## 5.11 Undo and Redo

The application should support:

- Undo previous drawing operations.
- Redo undone operations.
- Undo object creation.
- Undo object deletion.
- Undo movement and resizing.

History must be managed carefully so that one user's undo does not unexpectedly reverse another collaborator's independent work.

For the initial version, maintain operation history per user and define clear handling for collaborative changes.

## 5.12 Board Sharing

Users must be able to:

- Generate invitation links.
- Copy invitation links.
- Share boards with collaborators.
- Set editor or viewer permissions.
- Revoke access.

Private boards must not be accessible simply by guessing their IDs.

Invitation tokens must be securely generated and validated.

---

# 6. User Interface Requirements

## 6.1 Design Direction

The application should use a modern SaaS-style design.

Visual characteristics:

- Clean and minimal interface.
- Professional typography.
- Rounded UI components.
- Subtle shadows.
- Consistent spacing.
- Smooth transitions.
- Accessible color contrast.

The design must prioritize the canvas workspace.

## 6.2 Main Pages

### Page 1: Landing Page

Sections:

- Navigation bar.
- Hero section.
- Product introduction.
- Feature highlights.
- How it works.
- Collaboration preview.
- Call-to-action section.
- Footer.

### Page 2: Registration

- Name.
- Email.
- Password.
- Confirm password.
- Create account button.
- Login navigation.

### Page 3: Login

- Email.
- Password.
- Remember session option.
- Login button.
- Registration navigation.

### Page 4: Dashboard

- Sidebar navigation.
- User profile.
- Board creation.
- Recent boards.
- Shared boards.
- Board search.
- Board management.

### Page 5: Whiteboard Workspace

The main workspace should include:

Top toolbar:
- Board name.
- Save/sync status.
- Share button.
- Participant avatars.
- Settings.

Left toolbar:
- Selection.
- Pen.
- Highlighter.
- Eraser.
- Shapes.
- Text.
- Sticky notes.
- Image upload.

Canvas:
- Infinite-style drawing surface.
- Grid background.
- Live cursors.
- Board elements.

Bottom controls:
- Zoom controls.
- Fit-to-screen.
- Undo.
- Redo.

Right contextual panel:
- Selected element properties.
- Color.
- Stroke width.
- Font size.
- Fill and border settings.

The contextual panel should appear when relevant.

---

# 7. Data Model and Database Schema

## 7.1 User Collection

Fields:

- _id
- name
- email
- passwordHash
- avatar
- createdAt
- updatedAt

Email must be unique.

## 7.2 Board Collection

Fields:

- _id
- title
- ownerId
- description
- visibility
- background
- members
- createdAt
- updatedAt

Members contain:

- userId
- role
- joinedAt

Roles:

- owner
- editor
- viewer

## 7.3 BoardElement Collection

Fields:

- _id
- boardId
- elementId
- type
- position
- dimensions
- rotation
- style
- content
- metadata
- createdBy
- updatedBy
- createdAt
- updatedAt

Supported element types:

- stroke
- shape
- text
- sticky-note
- image

The schema must support type-specific content while maintaining a consistent common structure.

## 7.4 Invitation Collection

Fields:

- _id
- boardId
- tokenHash
- role
- createdBy
- expiresAt
- revokedAt
- createdAt

Invitation tokens must not be stored in plaintext.

## 7.5 Activity Collection

Optional collection for:

- User joined board.
- User left board.
- Board created.
- Board renamed.
- Member invited.
- Member removed.

Do not persist high-frequency cursor movements.

---

# 8. API Requirements

Base URL:

http://localhost:5000/api/v1

## 8.1 Authentication

POST /auth/register

POST /auth/login

POST /auth/logout

GET /auth/me

## 8.2 Board Management

GET /boards

POST /boards

GET /boards/:boardId

PATCH /boards/:boardId

DELETE /boards/:boardId

POST /boards/:boardId/duplicate

## 8.3 Board Elements

GET /boards/:boardId/elements

POST /boards/:boardId/elements

PATCH /boards/:boardId/elements/:elementId

DELETE /boards/:boardId/elements/:elementId

POST /boards/:boardId/elements/bulk

## 8.4 Image Upload

POST /uploads/images

DELETE /uploads/images/:imageId

## 8.5 Board Invitations

POST /boards/:boardId/invitations

GET /invitations/:token

POST /invitations/:token/accept

DELETE /boards/:boardId/invitations/:invitationId

All endpoints must implement appropriate authentication, authorization, and validation.

---

# 9. Socket.IO Event Architecture

## 9.1 Client-to-Server Events

Connection:

- board:join
- board:leave

Presence:

- cursor:move
- user:activity

Drawing:

- element:create
- element:update
- element:delete
- element:batch-update

Board synchronization:

- board:sync:request
- board:sync:ack

## 9.2 Server-to-Client Events

Presence:

- user:joined
- user:left
- cursor:updated
- users:updated

Drawing:

- element:created
- element:updated
- element:deleted

Board:

- board:sync:response
- board:sync:required

System:

- error
- connection:status

## 9.3 Synchronization Rules

1. Validate every incoming event.
2. Verify board membership.
3. Verify editing permission.
4. Validate element ownership and board association.
5. Broadcast accepted operations to the appropriate room.
6. Use unique operation IDs to prevent duplicate processing.
7. Keep event payloads small.
8. Throttle cursor events.
9. Persist board modifications asynchronously or in controlled batches.
10. Handle reconnect and board resynchronization.

The backend must be authoritative for permissions and accepted operations.

---

# 10. Offline and Reconnection Behavior

Although CollabCanvas uses a centralized Socket.IO architecture, it should provide basic offline resilience.

Required behavior:

- Preserve the latest locally available board state.
- Show disconnected status.
- Allow users to navigate and inspect locally cached content.
- Avoid silently losing pending changes.
- Reconnect automatically.
- Request the latest board state after reconnection.
- Reconcile locally pending operations against the latest server state.

The initial implementation should use operation IDs, server acknowledgements, and controlled resynchronization.

It must not claim fully decentralized or conflict-free offline collaboration.

---

# 11. Security Requirements

- Hash passwords using bcrypt.
- Validate JWT authentication.
- Protect private routes.
- Validate board access on every sensitive API and socket operation.
- Validate uploaded file formats and sizes.
- Prevent unauthorized room joining.
- Sanitize user-provided text.
- Apply rate limiting.
- Validate request payloads.
- Use secure CORS configuration.
- Prevent unauthorized element modification.
- Avoid exposing sensitive server errors.
- Protect invitation tokens.
- Never expose environment variables or secrets to the frontend.

---

# 12. Performance Requirements

Target performance:

- Real-time events should generally reach connected clients within 200 ms under normal local-network conditions.
- Cursor updates should be throttled.
- Drawing should remain responsive during continuous strokes.
- Board persistence should use batching or debouncing.
- Initial board loading should avoid unnecessary data transfers.
- Images should be validated and appropriately sized.
- Large boards should use rendering optimizations.
- Event listeners must be cleaned up when users leave rooms.

The canvas should use an efficient rendering approach, avoiding unnecessary full-canvas redraws.

---

# 13. Error Handling

The application must handle:

- Invalid login.
- Expired authentication.
- Unauthorized board access.
- Invalid invitation.
- Failed image uploads.
- Unsupported file formats.
- Socket disconnection.
- Socket reconnection.
- Server unavailability.
- Failed database operations.
- Invalid drawing operations.
- Duplicate operations.
- Conflicting updates.

User-facing messages should be understandable and actionable.

---

# 14. Testing Requirements

## 14.1 Frontend Testing

Test:

- Authentication forms.
- Dashboard rendering.
- Board creation.
- Drawing tools.
- Element selection.
- Element movement.
- Image upload.
- Undo and redo.
- Responsive layouts.

## 14.2 Backend Testing

Test:

- Authentication APIs.
- Board CRUD operations.
- Permission enforcement.
- Invitation validation.
- Image uploads.
- Element CRUD operations.
- Database persistence.

## 14.3 Real-Time Testing

Use at least two independent browser sessions.

Verify:

- Both users can join the same board.
- Drawing appears on both screens.
- Object movement synchronizes.
- Deletion synchronizes.
- Cursors update.
- User presence updates.
- Unauthorized users cannot join private rooms.
- Reconnection restores board state.
- Duplicate operations are handled safely.

## 14.4 Production Readiness

- Frontend build passes.
- Backend build passes.
- Automated tests pass.
- No critical console errors.
- No exposed secrets.
- API authorization verified.
- Socket authorization verified.

---

# 15. Project Scope

## 15.1 MVP Features

The first complete release must include:

1. Authentication.
2. User dashboard.
3. Board creation and management.
4. Infinite-style canvas.
5. Selection tool.
6. Pen tool.
7. Eraser.
8. Shapes.
9. Text.
10. Sticky notes.
11. Image upload.
12. Real-time drawing synchronization.
13. Live cursors.
14. Room-based collaboration.
15. Board persistence.
16. Board sharing.
17. Editor and viewer permissions.
18. Undo and redo.
19. Reconnection handling.

## 15.2 Out of Scope for Initial Release

- Video conferencing.
- Audio calls.
- AI-powered drawing.
- AI-generated diagrams.
- Screen sharing.
- Native mobile applications.
- Decentralized P2P synchronization.
- Yjs/CRDT integration.
- Enterprise billing.
- Paid subscriptions.
- Third-party cloud integrations.
- Advanced version history.

These features may be considered in future versions.

---

# 16. Environment Configuration

## Frontend

VITE_API_URL=http://localhost:5000/api/v1

VITE_SOCKET_URL=http://localhost:5000

## Backend

PORT=5000

NODE_ENV=development

MONGODB_URI=

JWT_SECRET=

CLIENT_URL=http://localhost:5173

MAX_UPLOAD_SIZE=10485760

UPLOAD_DIR=uploads

Never commit actual secrets or credentials to GitHub.

---

# 17. Development Principles

1. Follow a frontend-first implementation approach.
2. Use TypeScript throughout the application.
3. Maintain a clean separation between frontend and backend.
4. Use reusable React components.
5. Keep API logic separate from UI components.
6. Keep Socket.IO event handling modular.
7. Use centralized error handling.
8. Maintain strict validation.
9. Avoid unnecessary dependencies.
10. Do not introduce paid services.
11. Do not break existing functionality while adding features.
12. Test every major feature before proceeding.
13. Maintain responsive layouts.
14. Use consistent design tokens.
15. Keep the application maintainable and scalable.

---

# 18. Success Criteria

CollabCanvas will be considered successful when:

- Users can register and log in.
- Users can create and manage boards.
- Multiple users can join one board.
- Users can draw simultaneously.
- Drawing operations synchronize correctly.
- Live cursors work.
- Images can be uploaded and positioned.
- Board changes persist.
- Users can share boards.
- Permissions are enforced.
- Reconnection works without silent data loss.
- The application works reliably across supported desktop browsers.

---

# 19. Future Enhancements

Potential future additions:

- Export board as PNG.
- Export board as PDF.
- Download board data.
- Board templates.
- Presentation mode.
- Commenting and reactions.
- Version history.
- Advanced shape libraries.
- Keyboard shortcuts.
- Custom backgrounds.
- Collaborative text editing.
- P2P synchronization using WebRTC and Yjs as an optional architecture evolution.

---

# 20. Final Product Definition

CollabCanvas is a MERN-based real-time collaborative whiteboard that combines interactive drawing, image placement, room-based communication, live cursors, user presence, and persistent board storage.

Its main differentiator is providing a complete shared visual workspace where multiple users can simultaneously create, modify, and organize content with immediate synchronization.

**Final Technology Stack:**

- React + TypeScript
- Vite
- Tailwind CSS
- Zustand
- HTML5 Canvas API
- Node.js
- Express.js
- MongoDB + Mongoose
- Socket.IO
- JWT
- Multer
- Zod

**Project Name:** CollabCanvas

**Document Status:** PRD v1.0 — Ready for Implementation Planning.