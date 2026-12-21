# Backend setup

The server provides Phase 6 authentication APIs. The frontend continues using its local preview adapter until Phase 10.

## Local setup

Install Node.js 24 and MongoDB Community Edition. Start the MongoDB service and confirm it is listening on 127.0.0.1:27017. See the [MongoDB installation guide](https://www.mongodb.com/docs/manual/installation/) for platform instructions.

From the server directory, run `npm ci`, copy `.env.example` to `.env`, and replace the JWT secret with a random value of at least 32 characters. Set the frontend origin and MongoDB URI for your machine. Set GOOGLE_CLIENT_ID when Google sign-in is configured.

Run `npm run dev` for development, `npm run build` and `npm start` for the compiled server. Run `npm run lint`, `npm run typecheck`, and `npm test` for checks. API tests use an in-memory account adapter. To run the MongoDB integration test, set TEST_MONGODB_URI to a dedicated local test database before running npm test. Without it, that test is skipped.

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
