export function resolveBaseUrl(configuredBaseUrl, req) {
  if (configuredBaseUrl) {
    return configuredBaseUrl.replace(/\/+$/, "");
  }

  const protocol = req?.protocol || "http";
  const host = req?.get?.("host");

  if (!host) {
    throw new Error("Cannot resolve base URL without host");
  }

  return `${protocol}://${host}`;
}

export function parseAllowedHosts(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry).trim()).filter(Boolean);
  }

  return String(value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}
