function toTask(task) {
  return {
    id: task.id,
    userId: task.userId,
    title: task.title,
    completed: task.completed,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

export function createTaskStore(options = {}) {
  const { prisma } = options;
  if (!prisma) {
    throw new Error("createTaskStore requires prisma");
  }

  return {
    async init() {},
    async listTasks(userId, completed) {
      const where = { userId };
      if (typeof completed === "boolean") {
        where.completed = completed;
      }

      const tasks = await prisma.task.findMany({
        where,
        orderBy: { createdAt: "desc" },
      });

      return tasks.map(toTask);
    },
    async addTask(userId, title) {
      const task = await prisma.task.create({
        data: {
          userId,
          title,
          completed: false,
        },
      });

      return toTask(task);
    },
    async deleteTask(userId, taskId) {
      const result = await prisma.task.deleteMany({
        where: {
          id: taskId,
          userId,
        },
      });

      return result.count > 0;
    },
    async completeTask(userId, taskId) {
      const existing = await prisma.task.findFirst({
        where: {
          id: taskId,
          userId,
        },
      });

      if (!existing) {
        return null;
      }

      const task = await prisma.task.update({
        where: { id: existing.id },
        data: { completed: true },
      });

      return toTask(task);
    },
  };
}
