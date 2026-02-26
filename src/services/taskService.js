import {
  completeTaskInputSchema,
  createTaskInputSchema,
  deleteTaskInputSchema,
  getTasksInputSchema,
} from "../models/task.js";

function assertAuthContext(context) {
  if (!context || typeof context.userId !== "string" || !context.userId) {
    throw new Error("Missing authentication context");
  }
}

export function createTaskService({
  taskStore,
  userService = {
    async getUserById(userId) {
      return { id: userId, username: userId, role: "user" };
    },
  },
}) {
  return {
    async getMe(context) {
      assertAuthContext(context);
      const user = await userService.getUserById(context.userId);
      if (!user) {
        throw new Error("Unknown user");
      }

      return {
        id: user.id,
        username: user.username,
        role: user.role,
        scope: context.scope || "",
      };
    },
    async addTask(context, input) {
      assertAuthContext(context);
      const parsed = createTaskInputSchema.parse(input);
      return taskStore.addTask(context.userId, parsed.title);
    },
    async getTasks(context, input) {
      assertAuthContext(context);
      const parsed = getTasksInputSchema.parse(input);
      return taskStore.listTasks(context.userId, parsed.completed);
    },
    async deleteTask(context, input) {
      assertAuthContext(context);
      const parsed = deleteTaskInputSchema.parse(input);
      const deleted = await taskStore.deleteTask(context.userId, parsed.taskId);
      if (!deleted) {
        throw new Error("Task not found");
      }

      return { deleted, taskId: parsed.taskId };
    },
    async completeTask(context, input) {
      assertAuthContext(context);
      const parsed = completeTaskInputSchema.parse(input);
      const task = await taskStore.completeTask(context.userId, parsed.taskId);
      if (!task) {
        throw new Error("Task not found");
      }

      return task;
    },
  };
}
