# MCP Task Server (Node.js + Express)

OAuth-first MCP task server for ChatGPT.com connector testing.

## Features

- MCP task tools: `add_task`, `get_tasks`, `delete_task`, `complete_task`
- OAuth 2.1 authorization code + refresh token flow via `@node-oauth/oauth2-server`
- Confidential-client token exchange with `client_secret_post` and `client_secret_basic`
- Centralized environment config with Zod validation (`src/config/env.js`)
- Bearer-authenticated HTTP MCP transport
- Prisma v7 + PostgreSQL persistence
- Role-based user management (`admin`, `user`)

## Requirements

- Node.js 20+

## Onboarding & Initialization

```bash
npm install
cp .env.example .env
npm run db:up
npm run prisma:generate
npm run prisma:migrate:deploy
npm run bootstrap:admin -- --username admin --password "<strong-password>"
npm run bootstrap:users
npm run bootstrap:oauth-clients
npm run start
```

Server default: `http://localhost:3000`

Notes:
- For local schema iteration, use `npm run prisma:migrate:dev -- --name <change-name>` instead of `prisma:migrate:deploy`.
- Before running `bootstrap:oauth-clients`, update callback placeholders in `data/oauth-clients.providers.json`.
- Use `--force` on bootstrap scripts to overwrite existing records.

## Docker Postgres

```bash
npm run db:up
npm run db:logs
npm run db:down
```

Database reset (drops volume data):

```bash
npm run db:reset
```

## OAuth Endpoints

- `GET /oauth/authorize`
- `POST /oauth/authorize`
- `POST /oauth/token`
- `GET /.well-known/oauth-authorization-server`
- `GET /.well-known/openid-configuration`
- `GET /.well-known/oauth-protected-resource/mcp`

## GPT Actions Endpoints

- `GET /actions/openapi.json` (OpenAPI schema for GPT Builder)
- `GET /actions/me` (OAuth-protected identity endpoint)
- `GET /actions/tasks`
- `POST /actions/tasks`
- `POST /actions/tasks/{taskId}/complete`
- `DELETE /actions/tasks/{taskId}`

## Admin Endpoints (RBAC)

- `POST /admin/login` (username/password admin login, returns bearer token)
- `GET /admin/oauth/clients` (admin only)
- `POST /admin/oauth/clients` (admin only)
- `PATCH /admin/oauth/clients/{clientId}` (admin only)
- `POST /admin/oauth/clients/{clientId}/rotate-secret` (admin only)
- `DELETE /admin/oauth/clients/{clientId}` (admin only, soft-disable)

## Configuration

Environment is validated at startup via `src/config/env.js`.

Important env vars:

- `JWT_SECRET` (required)
- `PUBLIC_BASE_URL` (required in production)
- `DATABASE_URL` (required)
- `JWT_ISSUER`, `JWT_AUDIENCE`
- `OAUTH_CODE_TTL_SECONDS`, `OAUTH_ACCESS_TOKEN_TTL_SECONDS`, `OAUTH_REFRESH_TOKEN_TTL_SECONDS`
- `AUTH_RATE_LIMIT_MAX_ATTEMPTS`, `AUTH_RATE_LIMIT_WINDOW_SECONDS`, `AUTH_RATE_LIMIT_LOCKOUT_SECONDS`

Create the first admin user:

```bash
npm run bootstrap:admin -- --username admin --password "<strong-password>"
```

Seed bootstrap login users from JSON:

```bash
npm run bootstrap:users
```

Config file:
- `data/bootstrap-users.json`

To overwrite existing users (password/role/active), run:

```bash
npm run bootstrap:users -- --force
```

Create/manage OAuth clients via admin APIs (`/admin/oauth/clients*`) after bootstrapping an admin.

Or seed provider clients from JSON (ChatGPT, GPT Actions, Claude, Grok template):

```bash
npm run bootstrap:oauth-clients
```

Config file:
- `data/oauth-clients.providers.json`

Important:
- Replace each `REPLACE_WITH_*_CALLBACK` URI with the exact callback URL from that platform before running.
- To overwrite existing clients and rotate their secrets from config, run:

```bash
npm run bootstrap:oauth-clients -- --force
```

Generate secret hash:

```bash
node -e "import('./src/auth/secretHash.js').then(({hashSecret})=>console.log(hashSecret('replace-me')))"
```

## Connector Redirect URI Setup

Use exact redirect URIs per OAuth client. Redirect URIs must match connector platform settings exactly.

Seed defaults:

```bash
npm run bootstrap:oauth-clients
```

Force update existing clients from `data/oauth-clients.providers.json`:

```bash
npm run bootstrap:oauth-clients -- --force
```

### 1) ChatGPT MCP Connector (`chatgpt-mcp`)

Client in this repo:
- `clientId`: `chatgpt-mcp`
- Redirect URI: `https://chatgpt.com/connector_platform_oauth_redirect`

Connector settings:
- MCP URL: `https://<public-host>/mcp`
- Authorization URL: `https://<public-host>/oauth/authorize`
- Token URL: `https://<public-host>/oauth/token`
- Scope: `tasks:write`
- Client auth method: `client_secret_post` or `client_secret_basic`

### 2) Claude MCP Connector (`claude-mcp`)

Client in this repo:
- `clientId`: `claude-mcp`
- Redirect URIs:
  - `https://claude.ai/api/auth/callback`
  - `https://claude.ai/api/mcp/auth_callback`

Connector settings:
- MCP URL: `https://<public-host>/mcp`
- Authorization URL: `https://<public-host>/oauth/authorize`
- Token URL: `https://<public-host>/oauth/token`
- Scope: `tasks:write`

### 3) GPT Actions (`gpt-actions`)

Client in this repo:
- `clientId`: `gpt-actions`
- Redirect URI example in seeded config:
  - `https://chat.openai.com/aip/<gpt-id>/oauth/callback`

Important:
- Replace `<gpt-id>` with your actual GPT ID.
- If your builder provides a different callback, use that exact URL in `data/oauth-clients.providers.json`.

GPT Builder settings:
- Action schema URL: `https://<public-host>/actions/openapi.json`
- Authorization URL: `https://<public-host>/oauth/authorize`
- Token URL: `https://<public-host>/oauth/token`
- Scope: `tasks:write`
- Client auth method: `client_secret_post` or `client_secret_basic`

### 4) Assign/Rotate Client Secrets

After creating or updating clients, assign secrets in connector UIs to match this server.

Options:
- Use admin APIs:
  - `POST /admin/oauth/clients`
  - `POST /admin/oauth/clients/{clientId}/rotate-secret`
- Or keep using seeded clients and rotate with:
  - `npm run bootstrap:oauth-clients -- --force`

## MCP Endpoint

- `POST/GET/DELETE /mcp`
- Requires `Authorization: Bearer <access_token>`
- Required scope: `tasks:write`
- New sessions are only created from a valid MCP `initialize` request on `POST /mcp`
- Existing sessions must send `mcp-session-id` on follow-up `POST/GET/DELETE` calls

## GPT Builder Setup (OAuth + Identity)

1. In GPT Builder, add an Action and set schema URL to:
   - `https://<public-host>/actions/openapi.json`
2. Set OAuth using:
   - Authorize URL: `https://<public-host>/oauth/authorize`
   - Token URL: `https://<public-host>/oauth/token`
   - Client authentication method: `client_secret_post` (or `client_secret_basic`)
3. Connect account and test action call:
   - `GET /actions/me`
   - `POST /actions/tasks` with body `{ "title": "Try GPT action task" }`
   - `GET /actions/tasks`

## MCP Tools (HTTP)

- `add_task`: `{ title }`
- `get_tasks`: `{ completed? }`
- `delete_task`: `{ taskId }`
- `complete_task`: `{ taskId }`

`token` is no longer a tool argument.

## Runtime Transport

Default transport is HTTP:

```bash
npm run start
```

Use stdio transport:

```bash
npm run start:stdio
# or
node src/server.js --transport stdio
```

## ChatGPT.com Local Dev with ngrok

1. Start server:

```bash
npm run start
```

2. Expose locally:

```bash
ngrok http 3000
```

3. Configure your connector with:

- MCP URL: `https://<ngrok-id>.ngrok-free.app/mcp`
- OAuth authorize: `https://<ngrok-id>.ngrok-free.app/oauth/authorize`
- OAuth token: `https://<ngrok-id>.ngrok-free.app/oauth/token`

4. Ensure the exact callback URL required by your connector is present in your DB-backed OAuth client config.
5. Configure and store each client's secret in GPT/connector UI.

## stdio Transport

```bash
npm run start:stdio
```

## Tests

```bash
npm test
```
