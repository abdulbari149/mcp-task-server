import { z } from "zod";

export function registerCompleteTaskTool(server, handlers) {
  server.registerTool(
    "complete_task",
    {
      description: "Mark a task as complete",
      inputSchema: {
        taskId: z.string(),
      },
    },
    async (args) => {
      const task = await handlers.completeTask(args);
      return {
        content: [{ type: "text", text: `Task completed: ${JSON.stringify({ task })}` }],
        structuredContent: { task },
      };
    },
  );
}
