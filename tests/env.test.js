import test from "node:test";
import assert from "node:assert/strict";
import { loadEnv } from "../src/config/env.js";

test("loadEnv validates production PUBLIC_BASE_URL requirement", async () => {
  assert.throws(
    () =>
      loadEnv({
        NODE_ENV: "production",
        JWT_SECRET: "secret",
        PUBLIC_BASE_URL: "",
      }),
    /PUBLIC_BASE_URL is required in production/,
  );
});

test("loadEnv provides sane defaults and normalization", async () => {
  const env = loadEnv({
    NODE_ENV: "development",
    JWT_SECRET: "secret",
    PUBLIC_BASE_URL: "https://example.com",
    JWT_ISSUER: "",
  });

  assert.equal(env.jwtSecret, "secret");
  assert.equal(env.jwtIssuer, "https://example.com");
  assert.equal(env.usersFile.endsWith("data/users.json"), true);
  assert.equal(env.oauthCodeTtlSeconds, 300);
  assert.equal(env.oauthDebug, false);
});
