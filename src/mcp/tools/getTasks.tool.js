import { z } from "zod";

export function registerGetTasksTool(server, handlers) {
  server.registerTool(
    "get_tasks",
    {
      description: "List user tasks, optionally filtered by completion status",
      inputSchema: {
        completed: z.boolean().optional(),
      },
    },
    async (args) => {
      const tasks = await handlers.getTasks(args);
      return {
        content: [{ type: "text", text: `Tasks fetched: ${JSON.stringify({ tasks })}` }],
        structuredContent: { tasks },
      };
    },
  );
}
