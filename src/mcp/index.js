import { randomUUID } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { getAuthContext, runWithAuthContext } from "../auth/context.js";
import { createTaskMcpServer } from "./server.js";

function samePrincipal(left, right) {
  return left && right && left.userId === right.userId;
}

function parseScopes(payload) {
  if (!payload || typeof payload.scope !== "string") {
    return [];
  }

  return payload.scope.split(" ").filter(Boolean);
}

function getTokenExpiry(payload) {
  return typeof payload?.exp === "number" ? payload.exp : undefined;
}

function getSubject(payload) {
  if (!payload || typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Invalid token subject");
  }

  return payload.sub;
}

function toAuthContext(authInfo) {
  const userId = authInfo?.extra?.userId;
  if (typeof userId !== "string" || !userId) {
    throw new Error("Missing authenticated user");
  }

  return {
    userId,
    scope: authInfo.scopes.join(" "),
  };
}

function createHttpHandlers(taskService) {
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

function createStdioHandlers(taskService, userId) {
  if (!userId) {
    throw new Error("startStdioMcpServer requires userId");
  }
  const context = { userId, scope: "tasks:write" };
  return {
    async addTask(input) {
      return taskService.addTask(context, input);
    },
    async getTasks(input) {
      return taskService.getTasks(context, input);
    },
    async deleteTask(input) {
      return taskService.deleteTask(context, input);
    },
    async completeTask(input) {
      return taskService.completeTask(context, input);
    },
  };
}

export function createMcpSessionRouter({ verifyToken, taskService, requiredScope = "tasks:write", resourceServerUrl }) {
  const transports = new Map();
  const sessionAuth = new Map();
  const resourceMetadataUrl = resourceServerUrl
    ? getOAuthProtectedResourceMetadataUrl(new URL(resourceServerUrl))
    : undefined;

  const authMiddleware = requireBearerAuth({
    verifier: {
      async verifyAccessToken(token) {
        const payload = verifyToken(token);
        const userId = getSubject(payload);
        const scopes = parseScopes(payload);

        return {
          token,
          clientId: typeof payload.username === "string" ? payload.username : userId,
          scopes,
          expiresAt: getTokenExpiry(payload),
          extra: { userId },
        };
      },
    },
    requiredScopes: [requiredScope],
    resourceMetadataUrl,
  });

  async function handleMcpRequest(req, res) {
    let transport;
    const context = toAuthContext(req.auth);
    const sessionId = req.header("mcp-session-id");

    if (sessionId && transports.has(sessionId)) {
      transport = transports.get(sessionId);
      const currentContext = sessionAuth.get(sessionId);
      if (currentContext && !samePrincipal(currentContext, context)) {
        return res.status(403).json({ error: "Session is already bound to a different user" });
      }
      sessionAuth.set(sessionId, context);
    } else if (sessionId) {
      return res.status(404).json({ error: "Unknown MCP session" });
    } else if (!sessionId && req.method === "POST") {
      if (!isInitializeRequest(req.body)) {
        return res.status(400).json({
          error: "Session initialization required. Send initialize request to POST /mcp",
        });
      }

      const sessionTransport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => {
          transports.set(id, sessionTransport);
          sessionAuth.set(id, context);
        },
      });

      const sessionServer = createTaskMcpServer(createHttpHandlers(taskService));

      sessionTransport.onclose = () => {
        if (sessionTransport.sessionId) {
          transports.delete(sessionTransport.sessionId);
          sessionAuth.delete(sessionTransport.sessionId);
        }
      };

      await sessionServer.connect(sessionTransport);
      transport = sessionTransport;
    } else {
      return res.status(400).json({
        error: "No active MCP session. Start with POST /mcp",
      });
    }

    return runWithAuthContext(context, async () => {
      await transport.handleRequest(req, res, req.body);
    });
  }

  return {
    authMiddleware,
    handleMcpRequest,
  };
}

export async function startStdioMcpServer(taskService, userId) {
  const mcpServer = createTaskMcpServer(createStdioHandlers(taskService, userId));
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);
  return mcpServer;
}
