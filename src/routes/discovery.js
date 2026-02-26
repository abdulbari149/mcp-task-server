import { Router } from "express";
import { createDiscoveryController } from "../controllers/discoveryController.js";

export function createDiscoveryRoutes(config) {
  const router = Router();
  const controller = createDiscoveryController(config);

  router.get("/.well-known/oauth-authorization-server", (req, res) => controller.sendDiscoveryMetadata(req, res));
  router.get("/.well-known/openid-configuration", (req, res) => controller.sendDiscoveryMetadata(req, res));
  router.get("/.well-known/oauth-authorization-server/mcp", (req, res) => controller.sendDiscoveryMetadata(req, res));
  router.get("/.well-known/openid-configuration/mcp", (req, res) => controller.sendDiscoveryMetadata(req, res));
  router.get("/mcp/.well-known/openid-configuration", (req, res) => controller.sendDiscoveryMetadata(req, res));

  return router;
}
