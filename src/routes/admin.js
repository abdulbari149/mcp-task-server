import { Router } from "express";
import { requireRole } from "../middlewares/requireRole.js";
import { createAdminOAuthClientsController } from "../controllers/adminOAuthClientsController.js";
import { createAdminAuthController } from "../controllers/adminAuthController.js";

export function createAdminRoutes(config) {
  const router = Router();
  const { verifyToken, oauthClientStore, userService, auth } = config;

  const adminOnly = requireRole({
    verifyToken,
    requiredScope: "tasks:write",
    role: "admin",
  });

  const authController = createAdminAuthController({ userService, auth });
  const controller = createAdminOAuthClientsController({ oauthClientStore });

  router.post("/login", (req, res, next) => authController.login(req, res).catch(next));
  router.get("/oauth/clients", adminOnly, (req, res, next) => controller.listClients(req, res).catch(next));
  router.post("/oauth/clients", adminOnly, (req, res, next) => controller.createClient(req, res, next));
  router.patch("/oauth/clients/:clientId", adminOnly, (req, res, next) => controller.updateClient(req, res, next));
  router.post("/oauth/clients/:clientId/rotate-secret", adminOnly, (req, res, next) =>
    controller.rotateSecret(req, res, next),
  );
  router.delete("/oauth/clients/:clientId", adminOnly, (req, res, next) =>
    controller.deactivateClient(req, res).catch(next),
  );

  return router;
}
