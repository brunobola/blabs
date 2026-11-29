import { type ConnectionCatalogEntry, connectionRoutes } from "@t3tools/client-runtime/connection";
import { isLocalLoopbackHost } from "@t3tools/shared/hostClassification";
import * as Option from "effect/Option";

// Fork-only (Blabs).

/**
 * Whether a saved environment is reached on this PC. Blabs runs no server of its own, so such an
 * environment is the official T3 Code app's server.
 */
export function reachesThisPc(entry: ConnectionCatalogEntry): boolean {
  return connectionRoutes(entry).some(({ profile }) => {
    if (Option.isNone(profile) || profile.value._tag !== "BearerConnectionProfile") return false;
    try {
      return isLocalLoopbackHost(new URL(profile.value.httpBaseUrl).hostname);
    } catch {
      return false;
    }
  });
}
