import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth.js";
import { createActionsController } from "../controllers/actionsController.js";

export function createActionsRoutes(config) {
  const router = Router();
  const { verifyToken, taskService, configuredPublicBaseUrl, requiredScope = "tasks:write" } = config;

  const authMiddleware = requireAuth({ verifyToken, requiredScope });
  const controller = createActionsController({ taskService, configuredPublicBaseUrl });

  router.get("/openapi.json", (req, res) => controller.getOpenApi(req, res));
  router.get("/me", authMiddleware, (req, res, next) => controller.getMe(req, res, next));
  router.get("/tasks", authMiddleware, (req, res, next) => controller.listTasks(req, res, next));
  router.post("/tasks", authMiddleware, (req, res, next) => controller.createTask(req, res, next));
  router.post("/tasks/:taskId/complete", authMiddleware, (req, res, next) => controller.completeTask(req, res, next));
  router.delete("/tasks/:taskId", authMiddleware, (req, res, next) => controller.deleteTask(req, res, next));

  return router;
}
