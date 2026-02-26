import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAddTaskTool } from "./tools/addTask.tool.js";
import { registerGetTasksTool } from "./tools/getTasks.tool.js";
import { registerDeleteTaskTool } from "./tools/deleteTask.tool.js";
import { registerCompleteTaskTool } from "./tools/completeTask.tool.js";

export function createTaskMcpServer(handlers) {
  const server = new McpServer({
    name: "task-manager-mcp",
    version: "1.0.0",
  });

  registerAddTaskTool(server, handlers);
  registerGetTasksTool(server, handlers);
  registerDeleteTaskTool(server, handlers);
  registerCompleteTaskTool(server, handlers);

  return server;
}
