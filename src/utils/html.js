export function htmlEscape(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderAuthorizePage(params, errorMessage) {
  return `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Authorize MCP Access</title></head>
  <body style="font-family: sans-serif; max-width: 520px; margin: 2rem auto; line-height: 1.4;">
    <h1>Authorize Task MCP Access</h1>
    <p>Sign in and approve access for your ChatGPT connector.</p>
    ${errorMessage ? `<p style="color:#b00020;">${htmlEscape(errorMessage)}</p>` : ""}
    <form method="post" action="/oauth/authorize">
      <input type="hidden" name="response_type" value="${htmlEscape(params.response_type)}" />
      <input type="hidden" name="client_id" value="${htmlEscape(params.client_id)}" />
      <input type="hidden" name="redirect_uri" value="${htmlEscape(params.redirect_uri)}" />
      <input type="hidden" name="state" value="${htmlEscape(params.state || "")}" />
      <input type="hidden" name="scope" value="${htmlEscape(params.scope || "tasks:write")}" />
      <input type="hidden" name="code_challenge" value="${htmlEscape(params.code_challenge || "")}" />
      <input type="hidden" name="code_challenge_method" value="${htmlEscape(params.code_challenge_method || "")}" />
      <label>Username<br /><input name="username" required /></label><br /><br />
      <label>Password<br /><input type="password" name="password" required /></label><br /><br />
      <label><input type="checkbox" name="consent" value="yes" required /> I approve task access.</label><br /><br />
      <button type="submit">Authorize</button>
    </form>
  </body>
</html>`;
}
