import { loadEnv } from "../config/env.js";
import { hashSecret } from "../auth/secretHash.js";
import { createUserStore } from "../store/userStore.js";
import { createUserService } from "../services/userService.js";
import { prisma } from "../lib/prisma.js";

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === "--username") {
      args.username = value;
      i += 1;
    } else if (key === "--password") {
      args.password = value;
      i += 1;
    } else if (key === "--force") {
      args.force = true;
    }
  }
  return args;
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));
  if (!args.username || !args.password) {
    throw new Error("Usage: npm run bootstrap:admin -- --username <username> --password <password> [--force]");
  }

  await prisma.$connect();
  const userStore = createUserStore({ prisma });
  await userStore.init();
  const userService = createUserService({ userStore });

  const existing = await userStore.findByUsername(args.username, {
    includeInactive: true,
    includeSensitive: true,
  });

  if (existing && !args.force) {
    throw new Error("User already exists. Use --force to update role/password.");
  }

  let adminUser;
  if (existing && args.force) {
    await userStore.updateUser(existing.id, {
      passwordHash: hashSecret(args.password),
      role: "admin",
      active: true,
    });
    adminUser = await userStore.findById(existing.id);
  } else {
    adminUser = await userService.createUser({
      username: args.username,
      password: args.password,
      role: "admin",
      active: true,
    });
  }

  console.log(JSON.stringify({ id: adminUser.id, username: adminUser.username, role: adminUser.role }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
