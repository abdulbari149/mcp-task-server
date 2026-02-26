import test from "node:test";
import assert from "node:assert/strict";
import { createOAuthService } from "../src/auth/oauth.js";
import { createJwtAuth } from "../src/auth/jwt.js";
import { extractAuthContext } from "../src/auth/bearer.js";
import { hashSecret } from "../src/auth/secretHash.js";

function createClient(clientId = "test-client") {
  return {
    clientId,
    redirectUris: ["https://example.com/callback"],
    scopes: ["tasks:write"],
    clientSecretHash: hashSecret("top-secret"),
  };
}

test("oauth validates authorize requests", async () => {
  const oauth = createOAuthService({
    clients: [createClient("test-client")],
    scope: "tasks:write",
  });

  const valid = oauth.validateAuthorizeRequest({
    response_type: "code",
    client_id: "test-client",
    redirect_uri: "https://example.com/callback",
    state: "abc",
    scope: "tasks:write",
  });

  assert.equal(valid.clientId, "test-client");

  assert.throws(
    () =>
      oauth.validateAuthorizeRequest({
        response_type: "code",
        client_id: "wrong-client",
        redirect_uri: "https://example.com/callback",
      }),
    /Invalid client_id/,
  );
});

test("oauth code exchange works without PKCE when client secret is valid", async () => {
  const oauth = createOAuthService({
    clients: [createClient("test-client")],
    scope: "tasks:write",
  });

  const code = oauth.createAuthorizationCode({
    clientId: "test-client",
    redirectUri: "https://example.com/callback",
    userId: "user-demo",
    scope: "tasks:write",
  });

  const authClient = oauth.authenticateTokenClient({
    clientId: "test-client",
    clientSecret: "top-secret",
  });

  const exchange = oauth.exchangeAuthorizationCode({
    code,
    clientId: authClient.clientId,
    redirectUri: "https://example.com/callback",
  });

  assert.equal(exchange.userId, "user-demo");
  assert.equal(exchange.scope, "tasks:write");
});

test("oauth code exchange fails when client secret is invalid", async () => {
  const oauth = createOAuthService({
    clients: [createClient("test-client")],
    scope: "tasks:write",
  });

  assert.throws(
    () =>
      oauth.authenticateTokenClient({
        clientId: "test-client",
        clientSecret: "wrong-secret",
      }),
    /Invalid client credentials/,
  );
});

test("oauth supports multiple clients with per-client redirect URIs", async () => {
  const oauth = createOAuthService({
    clients: [
      {
        clientId: "mcp-client",
        redirectUris: ["https://mcp.example.com/callback"],
        scopes: ["tasks:write"],
        clientSecretHash: hashSecret("mcp-secret"),
      },
      {
        clientId: "gpt-actions-client",
        redirectUris: ["https://chatgpt.com/aip/test/oauth/callback"],
        scopes: ["tasks:write"],
        clientSecretHash: hashSecret("gpt-secret"),
      },
    ],
    scope: "tasks:write",
  });

  const request = oauth.validateAuthorizeRequest({
    response_type: "code",
    client_id: "gpt-actions-client",
    redirect_uri: "https://chatgpt.com/aip/test/oauth/callback",
    scope: "tasks:write",
  });

  assert.equal(request.clientId, "gpt-actions-client");

  const code = oauth.createAuthorizationCode({
    clientId: request.clientId,
    redirectUri: request.redirectUri,
    userId: "user-demo",
    scope: request.scope,
  });

  const exchange = oauth.exchangeAuthorizationCode({
    code,
    clientId: "gpt-actions-client",
    redirectUri: "https://chatgpt.com/aip/test/oauth/callback",
  });

  assert.equal(exchange.userId, "user-demo");
  assert.equal(exchange.scope, "tasks:write");

  assert.throws(
    () =>
      oauth.validateAuthorizeRequest({
        response_type: "code",
        client_id: "mcp-client",
        redirect_uri: "https://chatgpt.com/aip/test/oauth/callback",
      }),
    /Invalid redirect_uri/,
  );
});

test("oauth rejects insecure redirect URIs in client configuration", async () => {
  assert.throws(
    () =>
      createOAuthService({
        clients: [
          {
            clientId: "bad-client",
            redirectUris: ["http://evil.example.com/callback"],
            scopes: ["tasks:write"],
            clientSecretHash: hashSecret("secret"),
          },
        ],
      }),
    /must use https/,
  );
});

test("oauth can reload clients and rejects inactive clients", async () => {
  const oauth = createOAuthService({
    clients: [createClient("active-client")],
    scope: "tasks:write",
  });

  oauth.reloadClients([
    {
      clientId: "active-client",
      redirectUris: ["https://example.com/callback"],
      scopes: ["tasks:write"],
      clientSecretHash: hashSecret("top-secret"),
      active: false,
    },
  ]);

  assert.throws(
    () =>
      oauth.validateAuthorizeRequest({
        response_type: "code",
        client_id: "active-client",
        redirect_uri: "https://example.com/callback",
      }),
    /Client is inactive/,
  );
});

test("bearer auth extraction enforces scope", async () => {
  const auth = createJwtAuth({
    secret: "test-secret",
    expiresIn: "1h",
    issuer: "https://issuer.example.com",
    audience: "mcp-task-server",
  });

  const token = auth.signForUser(
    {
      id: "user-demo",
      username: "demo",
      role: "admin",
    },
    {
      scope: "tasks:write",
    },
  );

  const context = extractAuthContext(auth.verifyToken, `Bearer ${token}`, "tasks:write");
  assert.equal(context.userId, "user-demo");
  assert.equal(context.role, "admin");

  const noScopeToken = auth.signForUser(
    {
      id: "user-demo",
      username: "demo",
    },
    {
      scope: "profile:read",
    },
  );

  assert.throws(
    () => extractAuthContext(auth.verifyToken, `Bearer ${noScopeToken}`, "tasks:write"),
    /Missing required scope: tasks:write/,
  );
});
