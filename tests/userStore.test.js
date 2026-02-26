import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createUserStore } from "../src/store/userStore.js";
import { createUserService } from "../src/services/userService.js";

async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), "mcp-users-"));
  const usersFile = path.join(dir, "users.json");
  const userStore = createUserStore({ filePath: usersFile });
  await userStore.init();
  const userService = createUserService({ userStore });
  return { userStore, userService };
}

test("user store and service support create/auth/list with roles", async () => {
  const { userService, userStore } = await setup();
  const admin = await userService.createUser({
    username: "Admin",
    password: "very-strong-pass",
    role: "admin",
  });
  assert.equal(admin.role, "admin");

  const authed = await userService.authenticateUser("admin", "very-strong-pass");
  assert.equal(authed.id, admin.id);
  assert.equal(authed.role, "admin");

  const list = await userStore.listUsers();
  assert.equal(list.length, 1);
  assert.equal(list[0].username, "Admin");
});
