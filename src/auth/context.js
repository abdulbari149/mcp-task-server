import { AsyncLocalStorage } from "node:async_hooks";

const authContextStore = new AsyncLocalStorage();

export function runWithAuthContext(context, callback) {
  return authContextStore.run(context, callback);
}

export function getAuthContext() {
  const context = authContextStore.getStore();

  if (!context || typeof context.userId !== "string") {
    throw new Error("Missing authentication context");
  }

  return context;
}
