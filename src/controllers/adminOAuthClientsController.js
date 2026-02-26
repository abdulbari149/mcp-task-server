import { randomBytes } from "node:crypto";
import { z } from "zod";
import { hashSecret } from "../auth/secretHash.js";

const createClientSchema = z.object({
  clientId: z.string().trim().min(1),
  redirectUris: z.array(z.string().trim().min(1)).min(1),
  scopes: z.array(z.string().trim().min(1)).min(1).default(["tasks:write"]),
  clientSecret: z.string().trim().min(8).optional(),
  active: z.boolean().optional(),
});

const updateClientSchema = z.object({
  redirectUris: z.array(z.string().trim().min(1)).min(1).optional(),
  scopes: z.array(z.string().trim().min(1)).min(1).optional(),
  active: z.boolean().optional(),
});

const rotateSecretSchema = z.object({
  clientSecret: z.string().trim().min(8).optional(),
});

function generateClientSecret() {
  return randomBytes(24).toString("base64url");
}

export function createAdminOAuthClientsController({ oauthClientStore }) {
  return {
    async listClients(_req, res) {
      const clients = await oauthClientStore.listClients({ includeInactive: true, includeSecrets: false });
      return res.status(200).json({ clients });
    },

    async createClient(req, res, next) {
      try {
        const parsed = createClientSchema.parse(req.body || {});
        const plainSecret = parsed.clientSecret || generateClientSecret();
        const client = await oauthClientStore.createClient({
          clientId: parsed.clientId,
          redirectUris: parsed.redirectUris,
          scopes: parsed.scopes,
          clientSecretHash: hashSecret(plainSecret),
          createdBy: req.authContext.userId,
          active: parsed.active ?? true,
        });
        return res.status(201).json({ client, clientSecret: plainSecret });
      } catch (error) {
        next(error);
      }
    },

    async updateClient(req, res, next) {
      try {
        const parsed = updateClientSchema.parse(req.body || {});
        const updated = await oauthClientStore.updateClient(req.params.clientId, parsed);
        if (!updated) {
          return res.status(404).json({ error: "Client not found" });
        }
        return res.status(200).json({ client: updated });
      } catch (error) {
        next(error);
      }
    },

    async rotateSecret(req, res, next) {
      try {
        const parsed = rotateSecretSchema.parse(req.body || {});
        const plainSecret = parsed.clientSecret || generateClientSecret();
        const updated = await oauthClientStore.updateClient(req.params.clientId, {
          clientSecretHash: hashSecret(plainSecret),
        });
        if (!updated) {
          return res.status(404).json({ error: "Client not found" });
        }
        return res.status(200).json({ client: updated, clientSecret: plainSecret });
      } catch (error) {
        next(error);
      }
    },

    async deactivateClient(req, res) {
      const updated = await oauthClientStore.updateClient(req.params.clientId, { active: false });
      if (!updated) {
        return res.status(404).json({ error: "Client not found" });
      }
      return res.status(200).json({ client: updated });
    },
  };
}
