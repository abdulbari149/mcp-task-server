import { extractAuthContext } from "../auth/bearer.js";

export function requireAuth({ verifyToken, requiredScope = "tasks:write" }) {
  return (req, res, next) => {
    try {
      const context = extractAuthContext(verifyToken, req.header("authorization"), requiredScope);
      req.authContext = context;
      return next();
    } catch (error) {
      return res.status(401).json({ error: error instanceof Error ? error.message : "Unauthorized" });
    }
  };
}
