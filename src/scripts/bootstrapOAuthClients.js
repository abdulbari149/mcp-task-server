import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { loadEnv } from "../config/env.js";
import { hashSecret } from "../auth/secretHash.js";
import { createOAuthClientStore } from "../store/oauthClientStore.js";
import { prisma } from "../lib/prisma.js";

const providerClientSchema = z.object({
  provider: z.string().trim().min(1),
  clientId: z.string().trim().min(1),
  redirectUris: z.array(z.string().trim().min(1)).min(1),
  scopes: z.array(z.string().trim().min(1)).min(1).default(["tasks:write"]),
  active: z.boolean().default(true),
  clientSecret: z.string().trim().min(8).optional(),
});

const providerClientListSchema = z.array(providerClientSchema).min(1);

function parseArgs(argv) {
  const args = {
    file: path.join(process.cwd(), "data", "oauth-clients.providers.json"),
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

async function loadConfig(filePath) {
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = JSON.parse(raw);
  return providerClientListSchema.parse(parsed);
}

function createPlainSecret() {
  return randomBytes(24).toString("base64url");
}

async function upsertClient(oauthClientStore, entry, force) {
  const existing = await oauthClientStore.findByClientId(entry.clientId, { includeSecrets: true });
  const plainSecret = entry.clientSecret || createPlainSecret();

  if (existing && !force) {
    return {
      provider: entry.provider,
      clientId: entry.clientId,
      status: "skipped",
      reason: "already exists (use --force to overwrite)",
    };
  }

  if (existing && force) {
    const updated = await oauthClientStore.updateClient(entry.clientId, {
      redirectUris: entry.redirectUris,
      scopes: entry.scopes,
      active: entry.active,
      clientSecretHash: hashSecret(plainSecret),
    });

    return {
      provider: entry.provider,
      clientId: entry.clientId,
      status: "updated",
      redirectUris: updated.redirectUris,
      scopes: updated.scopes,
      clientSecret: plainSecret,
    };
  }

  const created = await oauthClientStore.createClient({
    clientId: entry.clientId,
    redirectUris: entry.redirectUris,
    scopes: entry.scopes,
    clientSecretHash: hashSecret(plainSecret),
    createdBy: null,
    active: entry.active,
  });

  return {
    provider: entry.provider,
    clientId: entry.clientId,
    status: "created",
    redirectUris: created.redirectUris,
    scopes: created.scopes,
    clientSecret: plainSecret,
  };
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));
  const config = await loadConfig(args.file);

  await prisma.$connect();
  const oauthClientStore = createOAuthClientStore({ prisma });
  await oauthClientStore.init();

  const results = [];
  for (const entry of config) {
    const result = await upsertClient(oauthClientStore, entry, args.force);
    results.push(result);
  }

  console.log(JSON.stringify({ file: args.file, force: args.force, results }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
