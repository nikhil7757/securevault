# SecureVault

A password strength analyzer and generator built for AIR-PS03. React, Vite, strict TypeScript and Node.js 24.

## Run locally

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:4173. Run `npm test` for isolated in-memory API tests and `npm run lint` for lint checks. Rebuild after changing the UI.

## Privacy and accounts

- The web UI estimates strength with zxcvbn and generates passwords with Web Crypto on the device. Copying places a password on your system clipboard. Strength ratings are estimates.
- Account passwords travel to the API for authentication. Only a salted scrypt verifier is persisted. Sessions use random tokens in HttpOnly, SameSite=Strict cookies with an eight-hour lifetime. Logout invalidates the server record.
- Local data lives in ignored `data/local.sqlite`. The users, sessions and security_preferences tables hold account records, token digests and generator options. No password history is kept.
- The optional POST endpoints /api/analyze and /api/generate process their inputs on the server. Use synthetic examples when testing. Send JSON and the X-SecureVault header set to 1 for writes. The browser only calls /api/register, /api/login, /api/logout, /api/session and /api/settings.

## Vercel

Use the Vite preset, Node 24 and a dedicated PostgreSQL database. Configure a pooled TLS connection string as server-only DATABASE_URL for each environment. Keep preview and production data separate. The server creates missing tables on first account access. Use a private database with no exposed data API. Account functions fail closed if the database is missing. The analyzer and generator work independently.

Before a wider rollout, add distributed rate limiting (the built-in limits are per process), email verification and account recovery. Use HTTPS outside localhost and set SECURE_COOKIE=true on non-Vercel HTTPS hosts.
