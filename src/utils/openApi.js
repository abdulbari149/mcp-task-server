function taskSchema() {
  return {
    type: "object",
    required: ["id", "userId", "title", "completed", "createdAt", "updatedAt"],
    properties: {
      id: { type: "string" },
      userId: { type: "string" },
      title: { type: "string" },
      completed: { type: "boolean" },
      createdAt: { type: "string", format: "date-time" },
      updatedAt: { type: "string", format: "date-time" },
    },
  };
}

export function buildActionsOpenApi(baseUrl) {
  const serverUrl = baseUrl.replace(/\/+$/, "");
  const privacyPolicyUrl = `${serverUrl}/privacy`;
  const task = taskSchema();
  const taskRef = { $ref: "#/components/schemas/Task" };

  return {
    openapi: "3.1.0",
    info: {
      title: "Task Manager Actions API",
      version: "1.0.0",
      description: "OAuth-protected API for GPT Actions.",
      termsOfService: privacyPolicyUrl,
      "x-privacyPolicyUrl": privacyPolicyUrl,
    },
    servers: [{ url: serverUrl }],
    paths: {
      "/actions/me": {
        get: {
          operationId: "getMyProfile",
          summary: "Get authenticated user profile",
          security: [{ oauth2: ["tasks:write"] }],
          responses: {
            200: {
              description: "Authenticated profile",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Me" },
                },
              },
            },
            401: { description: "Unauthorized" },
          },
        },
      },
      "/actions/tasks": {
        get: {
          operationId: "listTasks",
          summary: "List tasks for the authenticated user",
          security: [{ oauth2: ["tasks:write"] }],
          parameters: [
            {
              name: "completed",
              in: "query",
              required: false,
              schema: { type: "boolean" },
              description: "Filter tasks by completion status",
            },
          ],
          responses: {
            200: {
              description: "Task list",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TaskListResponse" },
                },
              },
            },
            401: { description: "Unauthorized" },
          },
        },
        post: {
          operationId: "createTask",
          summary: "Create a task for the authenticated user",
          security: [{ oauth2: ["tasks:write"] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateTaskRequest" },
              },
            },
          },
          responses: {
            200: {
              description: "Created task",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TaskResponse" },
                },
              },
            },
            400: { description: "Invalid request" },
            401: { description: "Unauthorized" },
          },
        },
      },
      "/actions/tasks/{taskId}/complete": {
        post: {
          operationId: "completeTask",
          summary: "Mark a task as complete",
          security: [{ oauth2: ["tasks:write"] }],
          parameters: [
            {
              name: "taskId",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            200: {
              description: "Updated task",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TaskResponse" },
                },
              },
            },
            401: { description: "Unauthorized" },
            404: { description: "Task not found" },
          },
        },
      },
      "/actions/tasks/{taskId}": {
        delete: {
          operationId: "deleteTask",
          summary: "Delete a task",
          security: [{ oauth2: ["tasks:write"] }],
          parameters: [
            {
              name: "taskId",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            200: {
              description: "Delete result",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DeleteTaskResponse" },
                },
              },
            },
            401: { description: "Unauthorized" },
            404: { description: "Task not found" },
          },
        },
      },
    },
    components: {
      schemas: {
        Task: task,
        Me: {
          type: "object",
          required: ["id", "username", "role", "scope"],
          properties: {
            id: { type: "string" },
            username: { type: "string" },
            role: { type: "string", enum: ["admin", "user"] },
            scope: { type: "string" },
          },
        },
        TaskListResponse: {
          type: "object",
          required: ["tasks"],
          properties: {
            tasks: {
              type: "array",
              items: taskRef,
            },
          },
        },
        CreateTaskRequest: {
          type: "object",
          required: ["title"],
          properties: {
            title: { type: "string", minLength: 1, maxLength: 200 },
          },
        },
        TaskResponse: {
          type: "object",
          required: ["task"],
          properties: {
            task: taskRef,
          },
        },
        DeleteTaskResponse: {
          type: "object",
          required: ["deleted", "taskId"],
          properties: {
            deleted: { type: "boolean" },
            taskId: { type: "string" },
          },
        },
      },
      securitySchemes: {
        oauth2: {
          type: "oauth2",
          flows: {
            authorizationCode: {
              authorizationUrl: `${serverUrl}/oauth/authorize`,
              tokenUrl: `${serverUrl}/oauth/token`,
              scopes: {
                "tasks:write": "Access user task tools and profile",
              },
            },
          },
        },
      },
    },
  };
}
