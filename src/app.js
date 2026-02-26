import express from "express";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { mcpAuthMetadataRouter } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { loadEnv } from "./config/env.js";
import { createJwtAuth } from "./auth/jwt.js";
import { createOAuthServer } from "./auth/oauthServer.js";
import { buildAuthorizationServerMetadata } from "./auth/discovery.js";
import { createTaskService } from "./services/taskService.js";
import { createUserService } from "./services/userService.js";
import { createOAuth2ModelService } from "./services/oauth2ModelService.js";
import { createTaskStore } from "./store/taskStore.js";
import { createUserStore } from "./store/userStore.js";
import { createOAuthClientStore } from "./store/oauthClientStore.js";
import { createRoutes } from "./routes/index.js";
import { createOAuthDebugLogger } from "./utils/oauthDebug.js";
import { parseAllowedHosts } from "./utils/url.js";
import { createMcpSessionRouter } from "./mcp/index.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { notFound } from "./middlewares/notFound.js";
import { prisma } from "./lib/prisma.js";

export async function createApp(options = {}) {
  const env = loadEnv(options.envOverrides);
  const prismaClient = options.prisma || prisma;
  await prismaClient.$connect();

  const configuredPublicBaseUrl = options.publicBaseUrl || env.publicBaseUrl;
  const allowedHosts = parseAllowedHosts(options.allowedHosts || env.allowedHosts);

  if (configuredPublicBaseUrl) {
    allowedHosts.push(new URL(configuredPublicBaseUrl).host);
  }

  const app = createMcpExpressApp({
    host: options.host || env.host,
    allowedHosts: allowedHosts.length ? Array.from(new Set(allowedHosts)) : undefined,
  });

  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  const taskStore = createTaskStore({
    prisma: prismaClient,
  });
  await taskStore.init();

  const userStore = createUserStore({
    prisma: prismaClient,
  });
  await userStore.init();
  const userService = createUserService({ userStore });

  const oauthClientStore = createOAuthClientStore({
    prisma: prismaClient,
  });
  await oauthClientStore.init();

  const auth = createJwtAuth({
    secret: options.jwtSecret || env.jwtSecret,
    expiresIn: options.jwtExpiresIn || env.jwtExpiresIn,
    issuer: options.jwtIssuer || env.jwtIssuer,
    audience: options.jwtAudience || env.jwtAudience,
  });

  const oauthDebugEnabled = options.oauthDebug ?? env.oauthDebug;
  const logOAuthDebug = createOAuthDebugLogger(Boolean(oauthDebugEnabled));

  const oauthModelService = createOAuth2ModelService({
    prisma: prismaClient,
    oauthClientStore,
    userService,
    auth,
    logOAuthDebug,
    accessTokenTtlSeconds: options.oauthAccessTokenTtlSeconds || env.oauthAccessTokenTtlSeconds,
    refreshTokenTtlSeconds: options.oauthRefreshTokenTtlSeconds || env.oauthRefreshTokenTtlSeconds,
    defaultScope: "tasks:write",
  });

  const oauthServer = createOAuthServer({
    model: oauthModelService.model,
    authorizationCodeTtlSeconds: options.oauthCodeTtlSeconds || env.oauthCodeTtlSeconds,
    accessTokenTtlSeconds: options.oauthAccessTokenTtlSeconds || env.oauthAccessTokenTtlSeconds,
    refreshTokenTtlSeconds: options.oauthRefreshTokenTtlSeconds || env.oauthRefreshTokenTtlSeconds,
    requireClientAuthentication: {
      authorization_code: true,
      refresh_token: true,
    },
  });
  const oauthAuthorizeMiddleware = oauthServer.authorize({
    authenticateHandler: {
      handle(req) {
        return req.oauthAuthenticatedUser;
      },
    },
  });
  const oauthTokenMiddleware = oauthServer.token();

  const taskService = createTaskService({ taskStore, userService });

  const port = Number(options.port || env.port || 3000);
  const resourceServerUrl = (configuredPublicBaseUrl || `http://localhost:${port}`).replace(/\/+$/, "");
  const oauthMetadata = buildAuthorizationServerMetadata(resourceServerUrl);

  const { authMiddleware, handleMcpRequest } = createMcpSessionRouter({
    verifyToken: auth.verifyToken,
    taskService,
    requiredScope: "tasks:write",
    resourceServerUrl: `${resourceServerUrl}/mcp`,
  });

  const mainRouter = createRoutes({
    configuredPublicBaseUrl,
    oauth: {
      oauthModelService,
      userService,
      logOAuthDebug,
      oauthAuthorizeMiddleware,
      oauthTokenMiddleware,
      rateLimit: {
        maxAttempts: env.authRateLimitMaxAttempts,
        windowSeconds: env.authRateLimitWindowSeconds,
        lockoutSeconds: env.authRateLimitLockoutSeconds,
      },
    },
    actions: {
      verifyToken: auth.verifyToken,
      taskService,
      configuredPublicBaseUrl,
      requiredScope: "tasks:write",
    },
    admin: {
      verifyToken: auth.verifyToken,
      oauthClientStore,
      userService,
      auth,
    },
    mcpAuthMetadataRouter: mcpAuthMetadataRouter({
      oauthMetadata,
      resourceServerUrl: new URL(`${resourceServerUrl}/mcp`),
      scopesSupported: ["tasks:write"],
      resourceName: "Task Manager MCP Server",
    }),
    mcpAuthMiddleware: authMiddleware,
    handleMcpRequest,
  });

  app.use(mainRouter);
  app.use(notFound);
  app.use(errorHandler);

  return {
    app,
    env,
    taskStore,
    taskService,
  };
}
