import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { hashSecret } from "../auth/secretHash.js";
import { createUserStore } from "../store/userStore.js";
import { createUserService } from "../services/userService.js";
import { prisma } from "../lib/prisma.js";

const userSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(8),
  role: z.enum(["admin", "user"]).default("user"),
  active: z.boolean().default(true),
});

const userListSchema = z.array(userSchema).min(1);

function parseArgs(argv) {
  const args = {
    file: path.join(process.cwd(), "data", "bootstrap-users.json"),
    force: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];

    if (key === "--file" && value) {
      args.file = path.resolve(process.cwd(), value);
      i += 1;
    } else if (key === "--force") {
      args.force = true;
    }
  }

  return args;
}

async function loadUsers(filePath) {
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = JSON.parse(raw);
  return userListSchema.parse(parsed);
}

async function seedUser({ userStore, userService, entry, force }) {
  const existing = await userStore.findByUsername(entry.username, {
    includeInactive: true,
    includeSensitive: true,
  });

  if (existing && !force) {
    return {
      username: entry.username,
      role: existing.role,
      status: "skipped",
      reason: "already exists (use --force to overwrite)",
    };
  }

  if (existing && force) {
    const updated = await userStore.updateUser(existing.id, {
      passwordHash: hashSecret(entry.password),
      role: entry.role,
      active: entry.active,
    });

    return {
      username: updated.username,
      role: updated.role,
      active: updated.active,
      status: "updated",
    };
  }

  const created = await userService.createUser({
    username: entry.username,
    password: entry.password,
    role: entry.role,
    active: entry.active,
  });

  return {
    username: created.username,
    role: created.role,
    active: created.active,
    status: "created",
  };
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));
  const users = await loadUsers(args.file);

  await prisma.$connect();
  const userStore = createUserStore({ prisma });
  await userStore.init();
  const userService = createUserService({ userStore });

  const results = [];
  for (const entry of users) {
    const result = await seedUser({ userStore, userService, entry, force: args.force });
    results.push(result);
  }

  console.log(
    JSON.stringify(
      {
        file: args.file,
        force: args.force,
        results,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
