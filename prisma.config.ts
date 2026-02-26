import { defineConfig } from "prisma/config";
import { loadEnv } from "./src/config/env.js";

const appEnv = loadEnv();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: appEnv.databaseUrl,
  },
});
