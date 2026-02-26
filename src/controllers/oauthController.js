import { z } from "zod";
import { renderAuthorizePage } from "../utils/html.js";
import { createFixedWindowRateLimiter } from "../utils/rateLimit.js";

function optionalNonEmptyString() {
  return z.preprocess(
    (value) => {
      if (typeof value !== "string") {
        return value;
      }
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    },
    z.string().min(1).optional(),
  );
}

function optionalPkceMethod() {
  return z.preprocess(
    (value) => {
      if (typeof value !== "string") {
        return value;
      }
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    },
    z.enum(["S256"]).optional(),
  );
}

const oauthAuthorizeQuerySchema = z.object({
  response_type: z.string(),
  client_id: z.string(),
  redirect_uri: z.string(),
  state: z.string().optional(),
  scope: z.string().optional(),
  code_challenge: optionalNonEmptyString(),
  code_challenge_method: optionalPkceMethod(),
});

const oauthAuthorizeFormSchema = oauthAuthorizeQuerySchema.extend({
  username: z.string().min(1),
  password: z.string().min(1),
  consent: z.string().optional(),
});

function errorCode(error, fallback = "invalid_request") {
  if (!error) {
    return fallback;
  }

  if (typeof error.name === "string" && error.name.length > 0) {
    return error.name;
  }

  return fallback;
}

function hasClientCredentials(req) {
  if (typeof req.body?.client_secret === "string" && req.body.client_secret.trim().length > 0) {
    return true;
  }

  const authHeader = req.header("authorization");
  return typeof authHeader === "string" && authHeader.startsWith("Basic ");
}

function traceId() {
  return `oauth-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function authMethodFromRequest(req) {
  const authHeader = req.header("authorization");
  if (typeof authHeader === "string" && authHeader.startsWith("Basic ")) {
    return "client_secret_basic";
  }
  if (typeof req.body?.client_secret === "string" && req.body.client_secret.trim().length > 0) {
    return "client_secret_post";
  }
  return "none";
}

export function createOAuthController({ oauthModelService, userService, logOAuthDebug, rateLimit, oauthAuthorizeMiddleware, oauthTokenMiddleware }) {
  const authorizeLimiter = createFixedWindowRateLimiter({
    maxAttempts: rateLimit.maxAttempts,
    windowSeconds: rateLimit.windowSeconds,
    lockoutSeconds: rateLimit.lockoutSeconds,
  });

  return {
    async getAuthorize(req, res) {
      const requestTraceId = traceId();
      const parsed = oauthAuthorizeQuerySchema.safeParse(req.query);
      logOAuthDebug("authorize_request_received", {
        traceId: requestTraceId,
        method: req.method,
        path: req.path,
        query: req.query,
        has_code_challenge: typeof req.query?.code_challenge === "string" && req.query.code_challenge.length > 0,
        code_challenge_method: req.query?.code_challenge_method || null,
      });
      if (!parsed.success) {
        logOAuthDebug("authorize_request_invalid_query", {
          traceId: requestTraceId,
          issues: parsed.error.issues,
        });
        return res.status(400).json({ error: "invalid_request" });
      }

      try {
        await oauthModelService.validateAuthorizeRequest(parsed.data);
        logOAuthDebug("authorize_request_render_page", {
          traceId: requestTraceId,
          client_id: parsed.data.client_id,
          redirect_uri: parsed.data.redirect_uri,
        });
        return res.status(200).type("html").send(renderAuthorizePage(parsed.data));
      } catch (error) {
        logOAuthDebug("authorize_request_error", {
          traceId: requestTraceId,
          error: error instanceof Error ? error.message : "Invalid request",
          stack: error instanceof Error ? error.stack : undefined,
          client_id: parsed.data.client_id,
          redirect_uri: parsed.data.redirect_uri,
        });

        try {
          const redirectTarget = new URL(parsed.data.redirect_uri);
          redirectTarget.searchParams.set("error", errorCode(error));
          if (parsed.data.state) {
            redirectTarget.searchParams.set("state", parsed.data.state);
          }

          return res.redirect(302, redirectTarget.toString());
        } catch {
          return res.status(400).json({ error: "invalid_request" });
        }
      }
    },

    async postAuthorize(req, res, next) {
      const requestTraceId = traceId();
      logOAuthDebug("authorize_submit_received", {
        traceId: requestTraceId,
        method: req.method,
        path: req.path,
        hasUsername: typeof req.body?.username === "string",
        hasPassword: typeof req.body?.password === "string",
        consent: req.body?.consent,
        client_id: req.body?.client_id,
        redirect_uri: req.body?.redirect_uri,
        has_code_challenge: typeof req.body?.code_challenge === "string" && req.body.code_challenge.length > 0,
        code_challenge_method: req.body?.code_challenge_method || null,
      });
      const parsed = oauthAuthorizeFormSchema.safeParse(req.body);
      if (!parsed.success) {
        logOAuthDebug("authorize_submit_invalid_form", {
          traceId: requestTraceId,
          issues: parsed.error.issues,
        });
        return res.status(400).type("html").send(renderAuthorizePage(req.body || {}, "Invalid authorization form"));
      }

      const limiterResult = authorizeLimiter(req, res, parsed.data.username);
      if (!limiterResult.allowed) {
        logOAuthDebug("authorize_submit_rate_limited", {
          traceId: requestTraceId,
          username: parsed.data.username,
        });
        return res
          .status(429)
          .type("html")
          .send(renderAuthorizePage(parsed.data, "Too many attempts. Please try again later."));
      }

      if (parsed.data.consent !== "yes") {
        logOAuthDebug("authorize_submit_consent_missing", {
          traceId: requestTraceId,
          username: parsed.data.username,
          client_id: parsed.data.client_id,
        });
        return res.status(400).type("html").send(renderAuthorizePage(parsed.data, "Consent is required"));
      }

      const user = await userService.authenticateUser(parsed.data.username, parsed.data.password);
      if (!user) {
        logOAuthDebug("authorize_submit_invalid_credentials", {
          traceId: requestTraceId,
          username: parsed.data.username,
          client_id: parsed.data.client_id,
        });
        return res.status(401).type("html").send(renderAuthorizePage(parsed.data, "Invalid credentials"));
      }

      try {
        await oauthModelService.validateAuthorizeRequest(parsed.data);
        req.oauthAuthenticatedUser = { id: user.id };
        logOAuthDebug("authorize_submit_validated", {
          traceId: requestTraceId,
          userId: user.id,
          client_id: parsed.data.client_id,
          redirect_uri: parsed.data.redirect_uri,
        });
        return next();
      } catch (error) {
        logOAuthDebug("authorize_submit_error", {
          traceId: requestTraceId,
          error: error instanceof Error ? error.message : "Authorization failed",
          stack: error instanceof Error ? error.stack : undefined,
          client_id: parsed.data.client_id,
          redirect_uri: parsed.data.redirect_uri,
        });

        try {
          const redirectTarget = new URL(parsed.data.redirect_uri);
          redirectTarget.searchParams.set("error", errorCode(error, "access_denied"));
          if (parsed.data.state) {
            redirectTarget.searchParams.set("state", parsed.data.state);
          }
          return res.redirect(302, redirectTarget.toString());
        } catch {
          return res.status(400).json({ error: "access_denied" });
        }
      }
    },

    postToken(req, res, next) {
      const requestTraceId = traceId();
      res.once("finish", () => {
        logOAuthDebug("token_request_finished", {
          traceId: requestTraceId,
          statusCode: res.statusCode,
        });
      });
      logOAuthDebug("token_request_received", {
        traceId: requestTraceId,
        method: req.method,
        path: req.path,
        grant_type: req.body?.grant_type,
        client_id: req.body?.client_id,
        has_code: typeof req.body?.code === "string",
        has_refresh_token: typeof req.body?.refresh_token === "string",
        has_redirect_uri: typeof req.body?.redirect_uri === "string",
        auth_method: authMethodFromRequest(req),
        user_agent: req.header("user-agent") || "",
      });
      if (!hasClientCredentials(req)) {
        logOAuthDebug("token_request_missing_client_credentials", {
          traceId: requestTraceId,
          grant_type: req.body?.grant_type,
          client_id: req.body?.client_id,
        });
        return res.status(401).json({
          error: "invalid_client",
          error_description: "Missing client credentials",
        });
      }

      req.oauthTraceId = requestTraceId;
      return next();
    },

    oauthErrorHandler(err, req, _res, next) {
      logOAuthDebug("oauth_middleware_error", {
        traceId: req.oauthTraceId || null,
        path: req.path,
        method: req.method,
        error: err instanceof Error ? err.message : "OAuth middleware error",
        name: err?.name,
        code: err?.code,
        status: err?.status,
      });
      return next(err);
    },

    authorizeMiddleware: oauthAuthorizeMiddleware,
    tokenMiddleware: oauthTokenMiddleware,
  };
}
