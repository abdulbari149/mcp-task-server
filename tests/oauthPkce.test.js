import test from "node:test";
import assert from "node:assert/strict";
import { createOAuthController } from "../src/controllers/oauthController.js";
import { createOAuth2ModelService } from "../src/services/oauth2ModelService.js";

function createMockRes() {
  return {
    statusCode: 200,
    contentType: undefined,
    body: undefined,
    redirectUrl: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    type(value) {
      this.contentType = value;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    redirect(code, url) {
      this.statusCode = code;
      this.redirectUrl = url;
      return this;
    },
  };
}

test("oauth authorize page preserves PKCE fields in hidden inputs", async () => {
  const controller = createOAuthController({
    oauthModelService: {
      async validateAuthorizeRequest() {
        return {};
      },
    },
    userService: {
      async authenticateUser() {
        return null;
      },
    },
    logOAuthDebug() {},
    rateLimit: {
      maxAttempts: 5,
      windowSeconds: 60,
      lockoutSeconds: 60,
    },
    oauthAuthorizeMiddleware: (_req, _res, next) => next(),
    oauthTokenMiddleware: (_req, _res, next) => next(),
  });

  const req = {
    method: "GET",
    path: "/oauth/authorize",
    query: {
      response_type: "code",
      client_id: "claude-mcp",
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      state: "state-1",
      scope: "tasks:write",
      code_challenge: "challenge-value",
      code_challenge_method: "S256",
    },
  };
  const res = createMockRes();

  await controller.getAuthorize(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.contentType, "html");
  assert.match(res.body, /name="code_challenge"/);
  assert.match(res.body, /value="challenge-value"/);
  assert.match(res.body, /name="code_challenge_method"/);
  assert.match(res.body, /value="S256"/);
});

test("oauth post authorize keeps PKCE fields through validation", async () => {
  const seen = [];
  const controller = createOAuthController({
    oauthModelService: {
      async validateAuthorizeRequest(params) {
        seen.push(params);
        return {};
      },
    },
    userService: {
      async authenticateUser() {
        return { id: "user-1" };
      },
    },
    logOAuthDebug() {},
    rateLimit: {
      maxAttempts: 5,
      windowSeconds: 60,
      lockoutSeconds: 60,
    },
    oauthAuthorizeMiddleware: (_req, _res, next) => next(),
    oauthTokenMiddleware: (_req, _res, next) => next(),
  });

  const req = {
    method: "POST",
    path: "/oauth/authorize",
    body: {
      response_type: "code",
      client_id: "claude-mcp",
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      state: "state-1",
      scope: "tasks:write",
      code_challenge: "challenge-value",
      code_challenge_method: "S256",
      username: "demo",
      password: "password",
      consent: "yes",
    },
  };
  const res = createMockRes();

  let nextCalled = false;
  await controller.postAuthorize(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].code_challenge, "challenge-value");
  assert.equal(seen[0].code_challenge_method, "S256");
});

function buildOauthModelService() {
  return createOAuth2ModelService({
    prisma: {},
    oauthClientStore: {
      async findByClientId(clientId) {
        if (clientId !== "claude-mcp") {
          return null;
        }

        return {
          clientId: "claude-mcp",
          active: true,
          redirectUris: ["https://claude.ai/api/mcp/auth_callback"],
          scopes: ["tasks:write"],
          clientSecretHash: "hash",
        };
      },
    },
    userService: {},
    auth: {},
    logOAuthDebug() {},
    defaultScope: "tasks:write",
  });
}

test("oauth model validation rejects unsupported PKCE method", async () => {
  const oauthModelService = buildOauthModelService();

  await assert.rejects(
    oauthModelService.validateAuthorizeRequest({
      response_type: "code",
      client_id: "claude-mcp",
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      scope: "tasks:write",
      code_challenge: "challenge-value",
      code_challenge_method: "plain",
    }),
    /Unsupported code_challenge_method|Invalid code_challenge_method/,
  );
});

test("oauth model validation accepts S256 PKCE and optional non-PKCE", async () => {
  const oauthModelService = buildOauthModelService();

  const withPkce = await oauthModelService.validateAuthorizeRequest({
    response_type: "code",
    client_id: "claude-mcp",
    redirect_uri: "https://claude.ai/api/mcp/auth_callback",
    scope: "tasks:write",
    code_challenge: "challenge-value",
    code_challenge_method: "S256",
  });
  assert.equal(withPkce.clientId, "claude-mcp");

  const withoutPkce = await oauthModelService.validateAuthorizeRequest({
    response_type: "code",
    client_id: "claude-mcp",
    redirect_uri: "https://claude.ai/api/mcp/auth_callback",
    scope: "tasks:write",
  });
  assert.equal(withoutPkce.clientId, "claude-mcp");
});

test("oauth model validation rejects partial PKCE payloads", async () => {
  const oauthModelService = buildOauthModelService();

  await assert.rejects(
    oauthModelService.validateAuthorizeRequest({
      response_type: "code",
      client_id: "claude-mcp",
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      scope: "tasks:write",
      code_challenge: "challenge-value",
    }),
    /Invalid code_challenge_method/,
  );

  await assert.rejects(
    oauthModelService.validateAuthorizeRequest({
      response_type: "code",
      client_id: "claude-mcp",
      redirect_uri: "https://claude.ai/api/mcp/auth_callback",
      scope: "tasks:write",
      code_challenge_method: "S256",
    }),
    /Invalid code_challenge/,
  );
});
