import { createTaskService } from "../services/taskService.js";
import { getAuthContext } from "../auth/context.js";

export function createTaskHandlers({ taskStore }) {
  const taskService = createTaskService({ taskStore });
  return {
    async addTask(input) {
      return taskService.addTask(getAuthContext(), input);
    },
    async getTasks(input) {
      return taskService.getTasks(getAuthContext(), input);
    },
    async deleteTask(input) {
      return taskService.deleteTask(getAuthContext(), input);
    },
    async completeTask(input) {
      return taskService.completeTask(getAuthContext(), input);
    },
  };
}
