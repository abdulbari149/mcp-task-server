import ExpressOAuthServer from "@node-oauth/express-oauth-server";

export function createOAuthServer(options = {}) {
  const {
    model,
    authorizationCodeTtlSeconds,
    accessTokenTtlSeconds,
    refreshTokenTtlSeconds,
    requireClientAuthentication,
  } = options;

  if (!model) {
    throw new Error("createOAuthServer requires model");
  }

  return new ExpressOAuthServer({
    model,
    authorizationCodeLifetime: Number(authorizationCodeTtlSeconds || 300),
    accessTokenLifetime: Number(accessTokenTtlSeconds || 3600),
    refreshTokenLifetime: Number(refreshTokenTtlSeconds || 1209600),
    allowBearerTokensInQueryString: false,
    requireClientAuthentication: requireClientAuthentication || {
      authorization_code: true,
      refresh_token: true,
    },
    alwaysIssueNewRefreshToken: true,
    useErrorHandler: true,
  });
}
