import { extractAuthContext } from "../auth/bearer.js";

export function requireRole({ verifyToken, requiredScope = "tasks:write", role }) {
  return (req, res, next) => {
    try {
      const context = extractAuthContext(verifyToken, req.header("authorization"), requiredScope);
      if (!context.role) {
        return res.status(403).json({ error: "Missing role" });
      }

      if (context.role !== role) {
        return res.status(403).json({ error: "Forbidden" });
      }

      req.authContext = context;
      return next();
    } catch (error) {
      return res.status(401).json({ error: error instanceof Error ? error.message : "Unauthorized" });
    }
  };
}
