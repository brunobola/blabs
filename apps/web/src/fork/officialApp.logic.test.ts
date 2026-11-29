import {
  BearerConnectionProfile,
  BearerConnectionTarget,
  type ConnectionCatalogEntry,
} from "@t3tools/client-runtime/connection";
import { EnvironmentId } from "@t3tools/contracts";
import * as Option from "effect/Option";
import { expect, it } from "vite-plus/test";

import { reachesThisPc } from "./officialApp.logic";

const environmentId = EnvironmentId.make("official");

const entry = (...httpBaseUrls: ReadonlyArray<string>): ConnectionCatalogEntry => {
  const routes = httpBaseUrls.map((httpBaseUrl, index) => {
    const target = new BearerConnectionTarget({
      environmentId,
      label: "PC",
      connectionId: `route-${index}`,
    });
    return {
      target,
      profile: Option.some(
        new BearerConnectionProfile({
          connectionId: `route-${index}`,
          environmentId,
          label: "PC",
          httpBaseUrl,
          wsBaseUrl: httpBaseUrl.replace(/^http/, "ws"),
        }),
      ),
    };
  });
  const [first, ...rest] = routes;
  return { ...first!, enabled: true, ...(rest.length > 0 ? { alternateRoutes: rest } : {}) };
};

it.each([
  [["http://127.0.0.1:3773"], true],
  [["http://localhost:3773"], true],
  [["http://[::1]:3773"], true],
  [["https://pc.tail1234.ts.net", "http://127.0.0.1:3773"], true],
  [["http://192.168.1.10:3773"], false],
  [["https://pc.tail1234.ts.net"], false],
] as const)("knows which saved environments are on this PC: %s", (urls, expected) => {
  expect(reachesThisPc(entry(...urls))).toBe(expected);
});
