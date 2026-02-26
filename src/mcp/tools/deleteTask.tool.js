import { z } from "zod";

export function registerDeleteTaskTool(server, handlers) {
  server.registerTool(
    "delete_task",
    {
      description: "Delete a task by ID",
      inputSchema: {
        taskId: z.string(),
      },
    },
    async (args) => {
      const result = await handlers.deleteTask(args);
      return {
        content: [{ type: "text", text: `Task deleted: ${JSON.stringify(result)}` }],
        structuredContent: result,
      };
    },
  );
}
