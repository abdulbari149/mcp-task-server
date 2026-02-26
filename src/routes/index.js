import { Router } from "express";
import { createDiscoveryRoutes } from "./discovery.js";
import { createOAuthRoutes } from "./oauth.js";
import { createActionsRoutes } from "./actions.js";
import { createAdminRoutes } from "./admin.js";

export function createRoutes(config) {
  const router = Router();

  router.use(createDiscoveryRoutes({ configuredPublicBaseUrl: config.configuredPublicBaseUrl }));
  router.use("/oauth", createOAuthRoutes(config.oauth));
  router.use("/actions", createActionsRoutes(config.actions));
  router.use("/admin", createAdminRoutes(config.admin));

  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  router.get("/privacy", (_req, res) => {
    res
      .status(200)
      .type("html")
      .send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Privacy Policy</title>
    <style>
      body { font-family: sans-serif; max-width: 760px; margin: 40px auto; padding: 0 16px; line-height: 1.6; }
      h1, h2 { line-height: 1.2; }
      code { background: #f3f3f3; padding: 2px 6px; border-radius: 4px; }
    </style>
  </head>
  <body>
    <h1>Privacy Policy</h1>
    <p>This service stores account, OAuth, and task data required to operate authenticated task management features.</p>
    <h2>Data We Process</h2>
    <p>User account identifiers, role, hashed passwords, OAuth client metadata, and task records.</p>
    <h2>How Data Is Used</h2>
    <p>Data is used only to authenticate users, authorize requests, and execute task operations.</p>
    <h2>Security</h2>
    <p>Secrets are stored as hashes where applicable, and access is enforced by OAuth bearer tokens and role-based controls.</p>
    <h2>Contact</h2>
    <p>For privacy requests, contact the service administrator.</p>
  </body>
</html>`);
  });

  router.use(config.mcpAuthMetadataRouter);
  router.all("/mcp", config.mcpAuthMiddleware, config.handleMcpRequest);

  return router;
}
