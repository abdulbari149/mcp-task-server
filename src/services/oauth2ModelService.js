import { randomBytes } from "node:crypto";
import { verifySecretHash } from "../auth/secretHash.js";

function normalizeScope(scope) {
  if (Array.isArray(scope)) {
    return scope.join(" ").trim() || null;
  }

  if (typeof scope === "string") {
    const normalized = scope
      .split(" ")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .join(" ");
    return normalized || null;
  }

  return null;
}

function asScopeArray(scope) {
  const normalized = normalizeScope(scope);
  return normalized ? normalized.split(" ") : [];
}

function tokenExpired(date) {
  return !(date instanceof Date) || date.getTime() <= Date.now();
}

function toClientModel(client) {
  return {
    id: client.clientId,
    grants: ["authorization_code", "refresh_token"],
    redirectUris: client.redirectUris,
  };
}

export function createOAuth2ModelService(options = {}) {
  const { prisma, oauthClientStore, userService, auth, accessTokenTtlSeconds, refreshTokenTtlSeconds, defaultScope } = options;
  const logOAuthDebug = typeof options.logOAuthDebug === "function" ? options.logOAuthDebug : () => {};

  if (!prisma || !oauthClientStore || !userService || !auth) {
    throw new Error("createOAuth2ModelService requires prisma, oauthClientStore, userService, and auth");
  }

  const accessTtl = Number(accessTokenTtlSeconds || 3600);
  const refreshTtl = Number(refreshTokenTtlSeconds || 1209600);
  const fallbackScope = defaultScope || "tasks:write";

  function createRefreshTokenValue() {
    return randomBytes(48).toString("base64url");
  }

  async function loadClient(clientId) {
    if (!clientId) {
      logOAuthDebug("model_load_client_missing_id", {});
      return null;
    }

    const client = await oauthClientStore.findByClientId(clientId, { includeSecrets: true });
    if (!client || client.active === false) {
      logOAuthDebug("model_load_client_not_found_or_inactive", { clientId });
      return null;
    }

    logOAuthDebug("model_load_client_success", {
      clientId,
      redirectUriCount: client.redirectUris.length,
      scopeCount: client.scopes.length,
      active: client.active,
    });
    return client;
  }

  function validateScopes(allowedScopes, requestedScope) {
    if (!requestedScope) {
      return fallbackScope;
    }

    const requested = asScopeArray(requestedScope);
    if (!requested.length) {
      return null;
    }

    const invalid = requested.find((scope) => !allowedScopes.includes(scope));
    if (invalid) {
      return null;
    }

    return requested.join(" ");
  }

  const model = {
    async getClient(clientId, clientSecret) {
      logOAuthDebug("model_get_client_start", {
        clientId: clientId || "",
        hasClientSecret: typeof clientSecret === "string",
      });
      const client = await loadClient(clientId);
      if (!client) {
        logOAuthDebug("model_get_client_failed", { clientId: clientId || "", reason: "client_not_found" });
        return null;
      }

      if (typeof clientSecret === "string") {
        if (!verifySecretHash(clientSecret, client.clientSecretHash)) {
          logOAuthDebug("model_get_client_failed", { clientId, reason: "client_secret_mismatch" });
          return null;
        }
      }

      logOAuthDebug("model_get_client_success", { clientId });
      return toClientModel(client);
    },

    async validateScope(user, client, scope) {
      const storedClient = await loadClient(client.id);
      if (!storedClient) {
        return null;
      }

      return validateScopes(storedClient.scopes, scope);
    },

    async verifyScope(token, scope) {
      const tokenScopes = asScopeArray(token.scope);
      const requested = asScopeArray(scope);
      if (!requested.length) {
        return true;
      }

      return requested.every((entry) => tokenScopes.includes(entry));
    },

    async saveAuthorizationCode(code, client, user) {
      logOAuthDebug("model_save_authorization_code_start", {
        clientId: client?.id,
        userId: user?.id,
        redirectUri: code?.redirectUri,
      });
      const saved = await prisma.oAuthAuthorizationCode.create({
        data: {
          authorizationCode: code.authorizationCode,
          expiresAt: code.expiresAt,
          redirectUri: code.redirectUri,
          scope: normalizeScope(code.scope),
          clientId: client.id,
          userId: user.id,
          codeChallenge: code.codeChallenge ?? null,
          codeChallengeMethod: code.codeChallengeMethod ?? null,
        },
      });

      return {
        authorizationCode: saved.authorizationCode,
        expiresAt: saved.expiresAt,
        redirectUri: saved.redirectUri,
        scope: asScopeArray(saved.scope),
        client: { id: saved.clientId },
        user: { id: saved.userId },
        codeChallenge: saved.codeChallenge,
        codeChallengeMethod: saved.codeChallengeMethod,
      };
    },

    async getAuthorizationCode(authorizationCode) {
      logOAuthDebug("model_get_authorization_code_start", {
        codePrefix: String(authorizationCode || "").slice(0, 8),
      });
      const code = await prisma.oAuthAuthorizationCode.findUnique({
        where: { authorizationCode },
      });

      if (!code || tokenExpired(code.expiresAt)) {
        logOAuthDebug("model_get_authorization_code_failed", {
          codeFound: Boolean(code),
          expired: Boolean(code && tokenExpired(code.expiresAt)),
        });
        return null;
      }

      return {
        authorizationCode: code.authorizationCode,
        expiresAt: code.expiresAt,
        redirectUri: code.redirectUri,
        scope: asScopeArray(code.scope),
        client: { id: code.clientId },
        user: { id: code.userId },
        codeChallenge: code.codeChallenge,
        codeChallengeMethod: code.codeChallengeMethod,
      };
    },

    async revokeAuthorizationCode(code) {
      const deleted = await prisma.oAuthAuthorizationCode.deleteMany({
        where: { authorizationCode: code.authorizationCode },
      });

      logOAuthDebug("model_revoke_authorization_code", {
        codePrefix: String(code?.authorizationCode || "").slice(0, 8),
        deletedCount: deleted.count,
      });
      return deleted.count > 0;
    },

    async generateAccessToken(client, user, scope) {
      logOAuthDebug("model_generate_access_token_start", {
        clientId: client?.id,
        userId: user?.id,
        scope: normalizeScope(scope) || fallbackScope,
      });
      const appUser = await userService.getUserById(user.id, { includeInactive: false });
      if (!appUser) {
        logOAuthDebug("model_generate_access_token_failed", {
          clientId: client?.id,
          userId: user?.id,
          reason: "user_not_found",
        });
        throw new Error("User not found for access token generation");
      }

      return auth.signForUser(appUser, {
        scope: normalizeScope(scope) || fallbackScope,
        expiresIn: `${accessTtl}s`,
      });
    },

    async generateRefreshToken() {
      logOAuthDebug("model_generate_refresh_token", {});
      return createRefreshTokenValue();
    },

    async saveToken(token, client, user) {
      const normalizedScope = normalizeScope(token.scope) || fallbackScope;
      logOAuthDebug("model_save_token_start", {
        clientId: client?.id,
        userId: user?.id,
        hasRefreshToken: Boolean(token.refreshToken),
        scope: normalizedScope,
      });

      await prisma.$transaction(async (tx) => {
        await tx.oAuthAccessToken.create({
          data: {
            accessToken: token.accessToken,
            accessTokenExpiresAt: token.accessTokenExpiresAt,
            scope: normalizedScope,
            clientId: client.id,
            userId: user.id,
          },
        });

        if (token.refreshToken && token.refreshTokenExpiresAt) {
          await tx.oAuthRefreshToken.create({
            data: {
              refreshToken: token.refreshToken,
              refreshTokenExpiresAt: token.refreshTokenExpiresAt,
              scope: normalizedScope,
              clientId: client.id,
              userId: user.id,
            },
          });
        }
      });

      logOAuthDebug("model_save_token_success", {
        clientId: client?.id,
        userId: user?.id,
      });
      return {
        accessToken: token.accessToken,
        accessTokenExpiresAt: token.accessTokenExpiresAt,
        refreshToken: token.refreshToken,
        refreshTokenExpiresAt: token.refreshTokenExpiresAt,
        scope: asScopeArray(normalizedScope),
        client: { id: client.id },
        user: { id: user.id },
      };
    },

    async getAccessToken(accessToken) {
      const token = await prisma.oAuthAccessToken.findUnique({
        where: { accessToken },
      });

      if (!token || token.revokedAt || tokenExpired(token.accessTokenExpiresAt)) {
        logOAuthDebug("model_get_access_token_failed", {
          found: Boolean(token),
          revoked: Boolean(token?.revokedAt),
          expired: Boolean(token && tokenExpired(token.accessTokenExpiresAt)),
        });
        return null;
      }

      return {
        accessToken: token.accessToken,
        accessTokenExpiresAt: token.accessTokenExpiresAt,
        scope: asScopeArray(token.scope),
        client: { id: token.clientId },
        user: { id: token.userId },
      };
    },

    async getRefreshToken(refreshToken) {
      logOAuthDebug("model_get_refresh_token_start", {
        tokenPrefix: String(refreshToken || "").slice(0, 8),
      });
      const token = await prisma.oAuthRefreshToken.findUnique({
        where: { refreshToken },
      });

      if (!token || token.revokedAt || tokenExpired(token.refreshTokenExpiresAt)) {
        logOAuthDebug("model_get_refresh_token_failed", {
          found: Boolean(token),
          revoked: Boolean(token?.revokedAt),
          expired: Boolean(token && tokenExpired(token.refreshTokenExpiresAt)),
        });
        return null;
      }

      return {
        refreshToken: token.refreshToken,
        refreshTokenExpiresAt: token.refreshTokenExpiresAt,
        scope: asScopeArray(token.scope),
        client: { id: token.clientId },
        user: { id: token.userId },
      };
    },

    async revokeToken(token) {
      const updated = await prisma.oAuthRefreshToken.updateMany({
        where: {
          refreshToken: token.refreshToken,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });

      logOAuthDebug("model_revoke_refresh_token", {
        tokenPrefix: String(token?.refreshToken || "").slice(0, 8),
        updatedCount: updated.count,
      });
      return updated.count > 0;
    },
  };

  return {
    model,
    async validateAuthorizeRequest(params) {
      logOAuthDebug("validate_authorize_request_start", {
        client_id: params?.client_id,
        redirect_uri: params?.redirect_uri,
        scope: params?.scope,
        response_type: params?.response_type,
        has_code_challenge: typeof params?.code_challenge === "string" && params.code_challenge.length > 0,
        code_challenge_method: params?.code_challenge_method || null,
      });
      if (params.response_type !== "code") {
        throw new Error("Unsupported response_type");
      }

      if (params.code_challenge && !params.code_challenge_method) {
        throw new Error("Invalid code_challenge_method");
      }

      if (!params.code_challenge && params.code_challenge_method) {
        throw new Error("Invalid code_challenge");
      }

      if (params.code_challenge_method && params.code_challenge_method !== "S256") {
        throw new Error("Unsupported code_challenge_method");
      }

      const client = await loadClient(params.client_id);
      if (!client) {
        throw new Error("Invalid client_id");
      }

      if (!params.redirect_uri || !client.redirectUris.includes(params.redirect_uri)) {
        throw new Error("Invalid redirect_uri");
      }

      const scope = validateScopes(client.scopes, params.scope || fallbackScope);
      if (!scope) {
        throw new Error("Invalid scope");
      }

      logOAuthDebug("validate_authorize_request_success", {
        client_id: params.client_id,
        redirect_uri: params.redirect_uri,
        scope,
        has_code_challenge: typeof params?.code_challenge === "string" && params.code_challenge.length > 0,
        code_challenge_method: params?.code_challenge_method || null,
      });
      return {
        clientId: client.clientId,
        redirectUri: params.redirect_uri,
        state: params.state,
        scope,
      };
    },
    async validateClientRedirect(clientId, redirectUri) {
      const client = await loadClient(clientId);
      if (!client || !redirectUri || !client.redirectUris.includes(redirectUri)) {
        return false;
      }

      return true;
    },
    defaultScope: fallbackScope,
    refreshTokenTtlSeconds: refreshTtl,
  };
}
