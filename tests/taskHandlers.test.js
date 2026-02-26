import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createTaskHandlers } from "../src/utils/taskHandlers.js";
import { createTaskStore } from "../src/store/taskStore.js";
import { runWithAuthContext } from "../src/auth/context.js";

async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), "mcp-task-"));
  const tasksFile = path.join(dir, "tasks.json");
  const taskStore = createTaskStore({ filePath: tasksFile });
  await taskStore.init();

  const handlers = createTaskHandlers({ taskStore });

  return { taskStore, handlers, tasksFile };
}

function asUser(userId, fn) {
  return runWithAuthContext({ userId, scope: "tasks:write" }, fn);
}

test("task lifecycle works for authenticated user", async () => {
  const { handlers } = await setup();

  const created = await asUser("user-demo", () => handlers.addTask({ title: "Ship MVP" }));
  assert.equal(created.title, "Ship MVP");
  assert.equal(created.completed, false);

  const list = await asUser("user-demo", () => handlers.getTasks({}));
  assert.equal(list.length, 1);
  assert.equal(list[0].id, created.id);

  const completed = await asUser("user-demo", () => handlers.completeTask({ taskId: created.id }));
  assert.equal(completed.completed, true);

  const doneList = await asUser("user-demo", () => handlers.getTasks({ completed: true }));
  assert.equal(doneList.length, 1);
  assert.equal(doneList[0].id, created.id);

  const deleted = await asUser("user-demo", () => handlers.deleteTask({ taskId: created.id }));
  assert.equal(deleted.deleted, true);

  const finalList = await asUser("user-demo", () => handlers.getTasks({}));
  assert.equal(finalList.length, 0);
});

test("tasks are isolated per user", async () => {
  const { handlers } = await setup();

  const user1Task = await asUser("user-demo", () => handlers.addTask({ title: "User1 task" }));
  await asUser("user-demo-2", () => handlers.addTask({ title: "User2 task" }));

  await assert.rejects(() => asUser("user-demo-2", () => handlers.completeTask({ taskId: user1Task.id })), /Task not found/);

  const user1Tasks = await asUser("user-demo", () => handlers.getTasks({}));
  const user2Tasks = await asUser("user-demo-2", () => handlers.getTasks({}));

  assert.equal(user1Tasks.length, 1);
  assert.equal(user2Tasks.length, 1);
  assert.notEqual(user1Tasks[0].id, user2Tasks[0].id);
});

test("missing auth context is rejected", async () => {
  const { handlers } = await setup();

  await assert.rejects(() => handlers.getTasks({}), /Missing authentication context/);
});

test("task persistence survives store re-initialization", async () => {
  const { handlers, tasksFile } = await setup();

  const created = await asUser("user-demo", () => handlers.addTask({ title: "Persist me" }));

  const freshStore = createTaskStore({ filePath: tasksFile });
  await freshStore.init();
  const reloaded = await freshStore.listTasks("user-demo");

  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].id, created.id);

  const raw = JSON.parse(await readFile(tasksFile, "utf8"));
  assert.equal(raw.tasks.length, 1);
});
