import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createTaskStore } from "../src/store/taskStore.js";
import { createTaskService } from "../src/services/taskService.js";

async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), "mcp-task-service-"));
  const tasksFile = path.join(dir, "tasks.json");
  const taskStore = createTaskStore({ filePath: tasksFile });
  await taskStore.init();

  return createTaskService({ taskStore });
}

test("task service supports identity and CRUD with auth context", async () => {
  const service = await setup();
  const context = { userId: "user-demo", scope: "tasks:write" };

  const me = await service.getMe(context);
  assert.equal(me.id, "user-demo");

  const created = await service.addTask(context, { title: "From service layer" });
  assert.equal(created.title, "From service layer");

  const tasks = await service.getTasks(context, {});
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].id, created.id);

  const completed = await service.completeTask(context, { taskId: created.id });
  assert.equal(completed.completed, true);

  const deleted = await service.deleteTask(context, { taskId: created.id });
  assert.equal(deleted.deleted, true);
});

test("task service enforces auth context and per-user isolation", async () => {
  const service = await setup();
  const userA = { userId: "user-demo", scope: "tasks:write" };
  const userB = { userId: "user-demo-2", scope: "tasks:write" };

  await assert.rejects(() => service.getTasks(undefined, {}), /Missing authentication context/);

  const created = await service.addTask(userA, { title: "Private task" });
  const userBTasks = await service.getTasks(userB, {});
  assert.equal(userBTasks.length, 0);

  await assert.rejects(() => service.completeTask(userB, { taskId: created.id }), /Task not found/);
});
