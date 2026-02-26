import path from "node:path";
import { fileURLToPath } from "node:url";
import { startHttpServer } from "./http.js";
import { startStdioServer } from "./stdio.js";

export function parseRuntimeArgs(argv = process.argv.slice(2)) {
  let transport = "http";

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--transport") {
      const value = argv[index + 1];
      if (value === "http" || value === "stdio") {
        transport = value;
        index += 1;
      }
    } else if (arg.startsWith("--transport=")) {
      const value = arg.split("=", 2)[1];
      if (value === "http" || value === "stdio") {
        transport = value;
      }
    }
  }

  return { transport };
}

export async function startByTransport(options = {}) {
  const { transport = "http" } = options;

  if (transport === "stdio") {
    await startStdioServer(options);
    return null;
  }

  return startHttpServer(options);
}

const currentFilePath = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFilePath) {
  const { transport } = parseRuntimeArgs();
  startByTransport({ transport }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
