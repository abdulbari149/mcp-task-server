export function createOAuthDebugLogger(enabled) {
  return function logOAuthDebug(event, details) {
    const isErrorEvent =
      String(event).includes("error") || String(event).includes("failed") || String(event).includes("missing");

    if (!enabled && !isErrorEvent) {
      return;
    }

    const timestamp = new Date().toISOString();
    console.log(`[oauth-debug] ${timestamp} ${event}`, details);
  };
}
