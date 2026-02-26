import { hashSecret } from "./auth/secretHash.js";
import { loadEnv } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { startStdioMcpServer } from "./mcp/index.js";
import { createTaskService } from "./services/taskService.js";
import { createUserService } from "./services/userService.js";
import { createTaskStore } from "./store/taskStore.js";
import { createUserStore } from "./store/userStore.js";

const STDIO_USERNAME = "local-stdio-user";
const STDIO_BOOTSTRAP_PASSWORD = "local-stdio-bootstrap-password";

async function ensureStdioUser(userStore) {
  const existing = await userStore.findByUsername(STDIO_USERNAME, {
    includeInactive: true,
    includeSensitive: false,
  });

  if (existing) {
    if (!existing.active || existing.role !== "user") {
      return userStore.updateUser(existing.id, {
        active: true,
        role: "user",
      });
    }
    return existing;
  }

  return userStore.createUser({
    username: STDIO_USERNAME,
    passwordHash: hashSecret(STDIO_BOOTSTRAP_PASSWORD),
    role: "user",
    active: true,
  });
}

export async function startStdioServer(options = {}) {
  loadEnv(options.envOverrides);
  const prismaClient = options.prisma || prisma;
  await prismaClient.$connect();

  const userStore = createUserStore({ prisma: prismaClient });
  const taskStore = createTaskStore({ prisma: prismaClient });
  const userService = createUserService({ userStore });
  const taskService = createTaskService({ taskStore, userService });

  const stdioUser = await ensureStdioUser(userStore);
  await startStdioMcpServer(taskService, stdioUser.id);
}
