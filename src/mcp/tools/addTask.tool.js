import { z } from "zod";

export function registerAddTaskTool(server, handlers) {
  server.registerTool(
    "add_task",
    {
      description: "Create a new task",
      inputSchema: {
        title: z.string().min(1).max(200),
      },
    },
    async (args) => {
      const task = await handlers.addTask(args);
      return {
        content: [{ type: "text", text: `Task created: ${JSON.stringify({ task })}` }],
        structuredContent: { task },
      };
    },
  );
}
