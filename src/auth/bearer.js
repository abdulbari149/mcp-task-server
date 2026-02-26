export function getBearerToken(authHeader) {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  return token || null;
}

export function hasRequiredScope(payload, requiredScope) {
  const scopeRaw = typeof payload.scope === "string" ? payload.scope : "";
  const scopes = scopeRaw.split(" ").filter(Boolean);
  return scopes.includes(requiredScope);
}

export function extractAuthContext(verifyToken, authHeader, requiredScope) {
  const token = getBearerToken(authHeader);
  if (!token) {
    throw new Error("Missing bearer token");
  }

  const payload = verifyToken(token);
  if (!payload || typeof payload.sub !== "string") {
    throw new Error("Invalid token subject");
  }

  if (!hasRequiredScope(payload, requiredScope)) {
    throw new Error(`Missing required scope: ${requiredScope}`);
  }

  return {
    userId: payload.sub,
    username: typeof payload.username === "string" ? payload.username : "",
    role: typeof payload.role === "string" ? payload.role : "",
    scope: typeof payload.scope === "string" ? payload.scope : "",
  };
}
