import { Router } from "express";
import { createOAuthController } from "../controllers/oauthController.js";

export function createOAuthRoutes(config) {
  const router = Router();
  const controller = createOAuthController(config);

  router.get("/authorize", (req, res, next) => controller.getAuthorize(req, res).catch(next));
  router.post(
    "/authorize",
    (req, res, next) => controller.postAuthorize(req, res, next).catch(next),
    controller.authorizeMiddleware,
  );
  router.post("/token", controller.postToken, controller.tokenMiddleware);
  router.use((err, req, res, next) => controller.oauthErrorHandler(err, req, res, next));

  return router;
}
