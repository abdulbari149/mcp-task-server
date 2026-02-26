import test from "node:test";
import assert from "node:assert/strict";
import { createMcpSessionRouter } from "../src/mcp/index.js";
import { createJwtAuth } from "../src/auth/jwt.js";

function createMockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    set(name, value) {
      this.headers[String(name).toLowerCase()] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function createAuthedReq(overrides = {}) {
  const headers = { ...(overrides.headers || {}) };
  return {
    method: overrides.method || "POST",
    body: overrides.body,
    headers,
    auth: overrides.auth || {
      token: "token-a",
      clientId: "client-a",
      scopes: ["tasks:write"],
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      extra: { userId: "user-a" },
    },
    header(name) {
      return headers[String(name).toLowerCase()];
    },
  };
}

test("SDK bearer auth middleware rejects missing bearer token", async () => {
  const auth = createJwtAuth({ secret: "test-secret", expiresIn: "1h" });
  const { authMiddleware } = createMcpSessionRouter({
    verifyToken: auth.verifyToken,
    taskService: {},
    requiredScope: "tasks:write",
    resourceServerUrl: "http://localhost:3000/mcp",
  });

  const req = { headers: {} };
  const res = createMockResponse();
  let nextCalled = false;

  await authMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.ok(res.headers["www-authenticate"]);
  assert.match(res.headers["www-authenticate"], /resource_metadata=/);
});

test("SDK bearer auth middleware accepts valid token and annotates req.auth", async () => {
  const auth = createJwtAuth({ secret: "test-secret", expiresIn: "1h" });
  const token = auth.signForUser(
    { id: "user-a", username: "demo-a" },
    { scope: "tasks:write" },
  );

  const { authMiddleware } = createMcpSessionRouter({
    verifyToken: auth.verifyToken,
    taskService: {},
    requiredScope: "tasks:write",
    resourceServerUrl: "http://localhost:3000/mcp",
  });

  const req = {
    headers: {
      authorization: `Bearer ${token}`,
    },
  };
  const res = createMockResponse();
  let nextCalled = false;

  await authMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
  assert.equal(req.auth.extra.userId, "user-a");
  assert.deepEqual(req.auth.scopes, ["tasks:write"]);
});

test("MCP handler rejects non-initialize POST when no session id is present", async () => {
  const auth = createJwtAuth({ secret: "test-secret", expiresIn: "1h" });
  const { handleMcpRequest } = createMcpSessionRouter({
    verifyToken: auth.verifyToken,
    taskService: {},
    requiredScope: "tasks:write",
    resourceServerUrl: "http://localhost:3000/mcp",
  });

  const req = createAuthedReq({
    method: "POST",
    body: {
      jsonrpc: "2.0",
      id: 1,
      method: "ping",
    },
  });
  const res = createMockResponse();

  await handleMcpRequest(req, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /Session initialization required/);
});

test("MCP handler rejects unknown session ids", async () => {
  const auth = createJwtAuth({ secret: "test-secret", expiresIn: "1h" });
  const { handleMcpRequest } = createMcpSessionRouter({
    verifyToken: auth.verifyToken,
    taskService: {},
    requiredScope: "tasks:write",
    resourceServerUrl: "http://localhost:3000/mcp",
  });

  const req = createAuthedReq({
    method: "POST",
    headers: {
      "mcp-session-id": "session-does-not-exist",
    },
    body: {
      jsonrpc: "2.0",
      id: 2,
      method: "ping",
    },
  });
  const res = createMockResponse();

  await handleMcpRequest(req, res);

  assert.equal(res.statusCode, 404);
  assert.match(res.body.error, /Unknown MCP session/);
});
