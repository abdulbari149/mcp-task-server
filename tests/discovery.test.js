import test from "node:test";
import assert from "node:assert/strict";
import { buildAuthorizationServerMetadata } from "../src/auth/discovery.js";
import { resolveBaseUrl } from "../src/utils/url.js";

test("buildAuthorizationServerMetadata returns OAuth discovery document", async () => {
  const baseUrl = "https://example.ngrok-free.app";
  const metadata = buildAuthorizationServerMetadata(baseUrl);

  assert.equal(metadata.issuer, baseUrl);
  assert.equal(metadata.authorization_endpoint, `${baseUrl}/oauth/authorize`);
  assert.equal(metadata.token_endpoint, `${baseUrl}/oauth/token`);
  assert.deepEqual(metadata.response_types_supported, ["code"]);
  assert.deepEqual(metadata.token_endpoint_auth_methods_supported, ["client_secret_post", "client_secret_basic"]);
  assert.deepEqual(metadata.code_challenge_methods_supported, ["S256"]);
});

test("resolveBaseUrl prefers configured base URL", async () => {
  const req = {
    protocol: "http",
    get(name) {
      return name.toLowerCase() === "host" ? "localhost:3000" : undefined;
    },
  };

  assert.equal(resolveBaseUrl("https://fixed.example.com/", req), "https://fixed.example.com");
});

test("resolveBaseUrl falls back to request protocol and host", async () => {
  const req = {
    protocol: "https",
    get(name) {
      return name.toLowerCase() === "host" ? "demo.ngrok-free.app" : undefined;
    },
  };

  assert.equal(resolveBaseUrl(undefined, req), "https://demo.ngrok-free.app");
});
