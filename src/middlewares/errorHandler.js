export function errorHandler(err, _req, res, _next) {
  const message = err instanceof Error ? err.message : "Internal server error";

  const oauthStatus = Number(err?.code);
  if (oauthStatus >= 400 && oauthStatus <= 599 && typeof err?.name === "string") {
    return res.status(oauthStatus).json({
      error: err.name,
      error_description: message,
    });
  }

  if (err?.name === "ZodError") {
    return res.status(400).json({ error: message || "Validation failed" });
  }

  if (message.includes("Missing bearer token") || message.includes("Invalid token") || message.includes("scope")) {
    return res.status(401).json({ error: message });
  }

  if (message.includes("Task not found") || message.includes("Client not found")) {
    return res.status(404).json({ error: message });
  }

  if (message.includes("completed must be") || message.includes("Invalid")) {
    return res.status(400).json({ error: message });
  }

  return res.status(500).json({ error: message });
}
