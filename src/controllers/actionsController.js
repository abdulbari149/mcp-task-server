import { buildActionsOpenApi } from "../utils/openApi.js";
import { resolveBaseUrl } from "../utils/url.js";
import { parseBooleanQuery } from "../utils/parseQuery.js";

export function createActionsController({ taskService, configuredPublicBaseUrl }) {
  return {
    getOpenApi(req, res) {
      const baseUrl = resolveBaseUrl(configuredPublicBaseUrl, req);
      return res.status(200).json(buildActionsOpenApi(baseUrl));
    },

    async getMe(req, res, next) {
      try {
        const profile = await taskService.getMe(req.authContext);
        return res.status(200).json(profile);
      } catch (error) {
        next(error);
      }
    },

    async listTasks(req, res, next) {
      try {
        const tasks = await taskService.getTasks(req.authContext, {
          completed: parseBooleanQuery(req.query.completed),
        });
        return res.status(200).json({ tasks });
      } catch (error) {
        next(error);
      }
    },

    async createTask(req, res, next) {
      try {
        const task = await taskService.addTask(req.authContext, req.body);
        return res.status(200).json({ task });
      } catch (error) {
        next(error);
      }
    },

    async completeTask(req, res, next) {
      try {
        const task = await taskService.completeTask(req.authContext, { taskId: req.params.taskId });
        return res.status(200).json({ task });
      } catch (error) {
        next(error);
      }
    },

    async deleteTask(req, res, next) {
      try {
        const result = await taskService.deleteTask(req.authContext, { taskId: req.params.taskId });
        return res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  };
}
