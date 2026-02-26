import jwt from "jsonwebtoken";
import { getEnv } from "../config/env.js";

function getRequiredSecret(secret) {
  if (!secret || String(secret).trim() === "") {
    throw new Error("JWT secret is required");
  }

  return secret;
}

export function createJwtAuth(options = {}) {
  const env = getEnv();
  const secret = getRequiredSecret(options.secret || env.jwtSecret);
  const expiresIn = options.expiresIn || env.jwtExpiresIn;
  const issuer = options.issuer || env.jwtIssuer || undefined;
  const audience = options.audience || env.jwtAudience || undefined;

  return {
    signForUser(user, signOptions = {}) {
      const payload = {
        username: user.username,
        role: user.role,
      };

      if (signOptions.scope) {
        payload.scope = signOptions.scope;
      }

      const jwtOptions = {
        subject: user.id,
        expiresIn: signOptions.expiresIn || expiresIn,
      };

      const resolvedIssuer = signOptions.issuer || issuer;
      const resolvedAudience = signOptions.audience || audience;
      if (resolvedIssuer) {
        jwtOptions.issuer = resolvedIssuer;
      }
      if (resolvedAudience) {
        jwtOptions.audience = resolvedAudience;
      }

      return jwt.sign(payload, secret, jwtOptions);
    },

    verifyToken(token) {
      try {
        const verifyOptions = {};
        if (issuer) {
          verifyOptions.issuer = issuer;
        }
        if (audience) {
          verifyOptions.audience = audience;
        }

        return jwt.verify(token, secret, verifyOptions);
      } catch {
        throw new Error("Invalid or expired token");
      }
    },
  };
}
