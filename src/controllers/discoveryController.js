import { buildAuthorizationServerMetadata } from "../auth/discovery.js";
import { resolveBaseUrl } from "../utils/url.js";

export function createDiscoveryController({ configuredPublicBaseUrl }) {
  return {
    sendDiscoveryMetadata(req, res) {
      try {
        const baseUrl = resolveBaseUrl(configuredPublicBaseUrl, req);
        return res.status(200).json(buildAuthorizationServerMetadata(baseUrl));
      } catch (error) {
        return res.status(500).json({
          error: error instanceof Error ? error.message : "Failed to build discovery metadata",
        });
      }
    },
  };
}
