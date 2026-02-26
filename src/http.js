import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";

export async function startHttpServer(options = {}) {
  const { app } = await createApp(options);
  const env = loadEnv(options.envOverrides);
  const port = Number(options.port || env.port || 3000);

  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      console.log(`MCP HTTP server listening on http://localhost:${port}`);
      resolve(server);
    });
  });
}
