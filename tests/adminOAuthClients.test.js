import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createAdminRoutes } from "../src/routes/admin.js";
import { createJwtAuth } from "../src/auth/jwt.js";

function createMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    body: undefined,
    headers,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      headers[String(name).toLowerCase()] = value;
      return this;
    },
    getHeader(name) {
      return headers[String(name).toLowerCase()];
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function createMemoryClientStore() {
  const clients = [];
  return {
    async listClients(opts = {}) {
      const list = clients.map(({ clientSecretHash, ...safe }) => safe);
      return opts.includeInactive ? list : list.filter((c) => c.active !== false);
    },
    async listClientsForOAuth() {
      return clients.filter((entry) => entry.active !== false);
    },
    async createClient(input) {
      const now = new Date().toISOString();
      const created = { ...input, active: input.active ?? true, createdAt: now, updatedAt: now };
      clients.push(created);
      const { clientSecretHash, ...safe } = created;
      return safe;
    },
    async updateClient(clientId, patch) {
      const client = clients.find((entry) => entry.clientId === clientId);
      if (!client) {
        return null;
      }
      Object.assign(client, patch);
      client.updatedAt = new Date().toISOString();
      const { clientSecretHash, ...safe } = client;
      return safe;
    },
  };
}

function makeRequest(app, method, path, options = {}) {
  return new Promise((resolve) => {
    const res = createMockRes();
    const req = {
      method,
      url: path,
      headers: options.headers || {},
      body: options.body,
      params: {},
      header(name) {
        const h = this.headers[String(name).toLowerCase()];
        return h !== undefined ? h : undefined;
      },
      get(name) {
        return this.header(name);
      },
    };

    const originalJson = res.json.bind(res);
    res.json = (payload) => {
      res.body = payload;
      originalJson(payload);
      resolve(res);
      return res;
    };

    res.on = () => res;
    res.set = () => res;
    res.writeHead = () => res;
    res.end = () => {
      resolve(res);
      return res;
    };

    app(req, res);
  });
}

test("admin routes block non-admin tokens", async () => {
  const app = express();
  app.use(express.json());
  const oauthClientStore = createMemoryClientStore();
  const auth = createJwtAuth({ secret: "test-secret", expiresIn: "1h" });
  app.use(
    "/admin",
    createAdminRoutes({
      verifyToken: auth.verifyToken,
      oauthClientStore,
      oauth: { reloadClients() {} },
    }),
  );

  const token = auth.signForUser({ id: "user-1", username: "user", role: "user" }, { scope: "tasks:write" });
  const res = await makeRequest(app, "GET", "/admin/oauth/clients", {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 403);
});

test("admin routes allow admin to create OAuth clients", async () => {
  const app = express();
  app.use(express.json());
  const oauthClientStore = createMemoryClientStore();
  let reloadCount = 0;
  const auth = createJwtAuth({ secret: "test-secret", expiresIn: "1h" });
  app.use(
    "/admin",
    createAdminRoutes({
      verifyToken: auth.verifyToken,
      oauthClientStore,
      oauth: {
        reloadClients() {
          reloadCount += 1;
        },
      },
    }),
  );

  const token = auth.signForUser({ id: "admin-1", username: "admin", role: "admin" }, { scope: "tasks:write" });
  const res = await makeRequest(app, "POST", "/admin/oauth/clients", {
    headers: { authorization: `Bearer ${token}` },
    body: {
      clientId: "gpt-actions-client",
      redirectUris: ["https://chatgpt.com/aip/example/oauth/callback"],
      scopes: ["tasks:write"],
      clientSecret: "super-secret-value",
    },
  });
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.client.clientId, "gpt-actions-client");
  assert.equal(typeof res.body.clientSecret, "string");
  assert.equal(reloadCount, 1);
});
