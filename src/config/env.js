import "dotenv/config";
import { z } from "zod";

function parseBoolean(value, defaultValue = false) {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }

  const normalized = String(value).trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

const optionalUrl = z
  .string()
  .trim()
  .optional()
  .refine((value) => !value || /^https?:\/\//.test(value), {
    message: "must be an absolute http(s) URL",
  });

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().trim().default("127.0.0.1"),
    PORT: z.coerce.number().int().positive().default(3000),
    PUBLIC_BASE_URL: optionalUrl,
    PRIVACY_POLICY_URL: optionalUrl,
    ALLOWED_HOSTS: z.string().optional().default(""),

    JWT_SECRET: z.string().trim().default(""),
    JWT_EXPIRES_IN: z.string().trim().default("1h"),
    JWT_ISSUER: optionalUrl,
    JWT_AUDIENCE: z.string().trim().default("mcp-task-server"),
    DATABASE_URL: z.string().trim().min(1),

    OAUTH_CODE_TTL_SECONDS: z.coerce.number().int().positive().default(300),
    OAUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
    OAUTH_REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(1209600),
    OAUTH_DEBUG: z
      .union([z.boolean(), z.string(), z.number()])
      .optional()
      .transform((value) => parseBoolean(value, false)),

    AUTH_RATE_LIMIT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(10),
    AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
    AUTH_RATE_LIMIT_LOCKOUT_SECONDS: z.coerce.number().int().positive().default(300),

    ADMIN_BOOTSTRAP_ENABLED: z
      .union([z.boolean(), z.string(), z.number()])
      .optional()
      .transform((value) => parseBoolean(value, false)),
  })
  .superRefine((raw, ctx) => {
    if (raw.NODE_ENV === "production" && !raw.PUBLIC_BASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["PUBLIC_BASE_URL"],
        message: "PUBLIC_BASE_URL is required in production",
      });
    }
  })
  .transform((raw) => ({
    nodeEnv: raw.NODE_ENV,
    host: raw.HOST,
    port: raw.PORT,
    publicBaseUrl: raw.PUBLIC_BASE_URL || null,
    privacyPolicyUrl: raw.PRIVACY_POLICY_URL || null,
    allowedHosts: raw.ALLOWED_HOSTS,

    jwtSecret: raw.JWT_SECRET,
    jwtExpiresIn: raw.JWT_EXPIRES_IN,
    jwtIssuer: raw.JWT_ISSUER || raw.PUBLIC_BASE_URL || null,
    jwtAudience: raw.JWT_AUDIENCE,
    databaseUrl: raw.DATABASE_URL,

    oauthCodeTtlSeconds: raw.OAUTH_CODE_TTL_SECONDS,
    oauthAccessTokenTtlSeconds: raw.OAUTH_ACCESS_TOKEN_TTL_SECONDS,
    oauthRefreshTokenTtlSeconds: raw.OAUTH_REFRESH_TOKEN_TTL_SECONDS,
    oauthDebug: raw.OAUTH_DEBUG,

    authRateLimitMaxAttempts: raw.AUTH_RATE_LIMIT_MAX_ATTEMPTS,
    authRateLimitWindowSeconds: raw.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    authRateLimitLockoutSeconds: raw.AUTH_RATE_LIMIT_LOCKOUT_SECONDS,
    adminBootstrapEnabled: raw.ADMIN_BOOTSTRAP_ENABLED,
  }));

let cachedEnv;

export function loadEnv(overrides = {}) {
  const merged = {
    ...process.env,
    ...overrides,
  };

  return envSchema.parse(merged);
}

export function getEnv() {
  if (!cachedEnv) {
    cachedEnv = loadEnv();
  }

  return cachedEnv;
}
