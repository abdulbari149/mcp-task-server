import { z } from "zod";

const stringArraySchema = z.array(z.string().trim().min(1)).min(1);

function toClientEntity(client, includeSecrets = false) {
  const mapped = {
    clientId: client.clientId,
    redirectUris: client.redirectUris.map((entry) => entry.uri),
    scopes: client.scopes.map((entry) => entry.scope),
    createdBy: client.createdBy || undefined,
    active: client.active,
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
  };

  if (includeSecrets) {
    return {
      ...mapped,
      clientSecretHash: client.clientSecretHash,
    };
  }

  return mapped;
}

function includeRelations() {
  return {
    redirectUris: {
      orderBy: { uri: "asc" },
    },
    scopes: {
      orderBy: { scope: "asc" },
    },
  };
}

export function createOAuthClientStore(options = {}) {
  const { prisma } = options;
  if (!prisma) {
    throw new Error("createOAuthClientStore requires prisma");
  }

  async function replaceChildCollections(tx, clientId, redirectUris, scopes) {
    await tx.oAuthClientRedirectUri.deleteMany({ where: { clientId } });
    await tx.oAuthClientScope.deleteMany({ where: { clientId } });

    await tx.oAuthClientRedirectUri.createMany({
      data: redirectUris.map((uri) => ({ clientId, uri })),
    });
    await tx.oAuthClientScope.createMany({
      data: scopes.map((scope) => ({ clientId, scope })),
    });
  }

  return {
    async init() {},
    async listClients({ includeInactive = true, includeSecrets = false } = {}) {
      const clients = await prisma.oAuthClient.findMany({
        where: includeInactive ? undefined : { active: true },
        include: includeRelations(),
        orderBy: { createdAt: "desc" },
      });

      return clients.map((entry) => toClientEntity(entry, includeSecrets));
    },
    async listClientsForOAuth() {
      const clients = await prisma.oAuthClient.findMany({
        where: { active: true },
        include: includeRelations(),
        orderBy: { createdAt: "desc" },
      });

      return clients.map((entry) => ({
        clientId: entry.clientId,
        redirectUris: entry.redirectUris.map((row) => row.uri),
        scopes: entry.scopes.map((row) => row.scope),
        clientSecretHash: entry.clientSecretHash,
        active: entry.active !== false,
      }));
    },
    async findByClientId(clientId, { includeSecrets = false } = {}) {
      const client = await prisma.oAuthClient.findUnique({
        where: { clientId },
        include: includeRelations(),
      });
      if (!client) {
        return null;
      }

      return toClientEntity(client, includeSecrets);
    },
    async createClient({ clientId, redirectUris, scopes, clientSecretHash, createdBy, active = true }) {
      const parsedRedirectUris = stringArraySchema.parse(redirectUris);
      const parsedScopes = stringArraySchema.parse(scopes);
      const parsedSecretHash = z.string().trim().min(1).parse(clientSecretHash);

      try {
        const created = await prisma.$transaction(async (tx) => {
          const client = await tx.oAuthClient.create({
            data: {
              clientId,
              clientSecretHash: parsedSecretHash,
              createdBy,
              active: Boolean(active),
            },
          });

          await replaceChildCollections(tx, client.clientId, parsedRedirectUris, parsedScopes);

          return tx.oAuthClient.findUniqueOrThrow({
            where: { clientId: client.clientId },
            include: includeRelations(),
          });
        });

        return toClientEntity(created, false);
      } catch (error) {
        if (error?.code === "P2002") {
          throw new Error("clientId already exists");
        }
        throw error;
      }
    },
    async updateClient(clientId, patch = {}) {
      const existing = await prisma.oAuthClient.findUnique({
        where: { clientId },
        include: includeRelations(),
      });
      if (!existing) {
        return null;
      }

      const hasUris = patch.redirectUris !== undefined;
      const hasScopes = patch.scopes !== undefined;
      const parsedRedirectUris = hasUris ? stringArraySchema.parse(patch.redirectUris) : null;
      const parsedScopes = hasScopes ? stringArraySchema.parse(patch.scopes) : null;

      const updated = await prisma.$transaction(async (tx) => {
        const data = {};
        if (patch.clientSecretHash !== undefined) {
          data.clientSecretHash = z.string().trim().min(1).parse(patch.clientSecretHash);
        }
        if (patch.active !== undefined) {
          data.active = Boolean(patch.active);
        }

        if (Object.keys(data).length > 0) {
          await tx.oAuthClient.update({
            where: { clientId },
            data,
          });
        }

        if (parsedRedirectUris || parsedScopes) {
          await replaceChildCollections(
            tx,
            clientId,
            parsedRedirectUris || existing.redirectUris.map((row) => row.uri),
            parsedScopes || existing.scopes.map((row) => row.scope),
          );
        }

        return tx.oAuthClient.findUniqueOrThrow({
          where: { clientId },
          include: includeRelations(),
        });
      });

      return toClientEntity(updated, false);
    },
  };
}
