# CollabCanvas

A real-time collaborative whiteboard project built with React, TypeScript, Node.js, MongoDB and Socket.IO.

## Current progress

Phase 1 provides the frontend foundation and design-system showcase.

## Run the frontend

```powershell
cd client
npm install
npm run dev
```

## Checks

```powershell
npm run lint
npm test
npm run build
```

Browser tests use Microsoft Edge.

## Backend and image storage

Configure the Atlas connection and session settings in `server/.env` using `server/.env.example` as a template. Run `npm ci` and `npm run dev` from `server`. Image files are stored in the server's `uploads` directory by default. See `server/README.md` for storage, cleanup and verification instructions.
