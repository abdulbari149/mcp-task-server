import test from "node:test";
import assert from "node:assert/strict";
import { buildActionsOpenApi } from "../src/utils/openApi.js";

test("buildActionsOpenApi uses oauth endpoints from base URL", async () => {
  const baseUrl = "https://example.trycloudflare.com";
  const spec = buildActionsOpenApi(baseUrl);

  assert.equal(spec.openapi, "3.1.0");
  assert.equal(spec.servers[0].url, baseUrl);
  assert.equal(
    spec.components.securitySchemes.oauth2.flows.authorizationCode.authorizationUrl,
    `${baseUrl}/oauth/authorize`,
  );
  assert.equal(spec.components.securitySchemes.oauth2.flows.authorizationCode.tokenUrl, `${baseUrl}/oauth/token`);
});

test("buildActionsOpenApi exposes /actions/me operation", async () => {
  const spec = buildActionsOpenApi("https://example.trycloudflare.com");
  const operation = spec.paths["/actions/me"].get;

  assert.equal(operation.operationId, "getMyProfile");
  assert.deepEqual(operation.security, [{ oauth2: ["tasks:write"] }]);
});

test("buildActionsOpenApi exposes full task CRUD operations", async () => {
  const spec = buildActionsOpenApi("https://example.trycloudflare.com");

  assert.equal(spec.paths["/actions/tasks"].get.operationId, "listTasks");
  assert.equal(spec.paths["/actions/tasks"].post.operationId, "createTask");
  assert.equal(spec.paths["/actions/tasks/{taskId}/complete"].post.operationId, "completeTask");
  assert.equal(spec.paths["/actions/tasks/{taskId}"].delete.operationId, "deleteTask");
});
