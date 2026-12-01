import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { MAX_RECENT_MODELS, recentModelsFor, recentModelsKey } from "./modelPickerRecents";

const LOCAL = EnvironmentId.make("local");
const REMOTE = EnvironmentId.make("remote");

const shell = (
  instanceId: string,
  model: string,
  at: string | null,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell =>
  ({
    environmentId: LOCAL,
    deletedAt: null,
    modelSelection: { instanceId, model },
    latestUserAuthoredMessageAt: at,
    latestUserMessageAt: at,
    ...overrides,
  }) as unknown as EnvironmentThreadShell;

const recents = (
  threads: ReadonlyArray<EnvironmentThreadShell>,
  environmentId: EnvironmentId | null = LOCAL,
) => recentModelsFor(recentModelsKey(threads), environmentId);

describe("recentModelsKey", () => {
  it("lists each model once, newest use first", () => {
    expect(
      recents([
        shell("claude", "opus", "2026-11-01T10:00:00.000Z"),
        shell("codex", "gpt", "2026-11-03T10:00:00.000Z"),
        shell("claude", "opus", "2026-11-05T10:00:00.000Z"),
      ]),
    ).toEqual([
      { instanceId: "claude", model: "opus" },
      { instanceId: "codex", model: "gpt" },
    ]);
  });

  it("keeps the same model on two instances apart", () => {
    expect(
      recents([
        shell("claude", "opus", "2026-11-01T10:00:00.000Z"),
        shell("claude_work", "opus", "2026-11-02T10:00:00.000Z"),
      ]),
    ).toEqual([
      { instanceId: "claude_work", model: "opus" },
      { instanceId: "claude", model: "opus" },
    ]);
  });

  it("keeps environments apart", () => {
    const threads = [
      shell("claude", "opus", "2026-11-01T10:00:00.000Z", { environmentId: REMOTE }),
      shell("codex", "gpt", "2026-11-01T10:00:00.000Z"),
    ];
    expect(recents(threads, REMOTE)).toEqual([{ instanceId: "claude", model: "opus" }]);
    expect(recents(threads, LOCAL)).toEqual([{ instanceId: "codex", model: "gpt" }]);
  });

  it("skips deleted threads and threads never sent", () => {
    expect(
      recents([
        shell("claude", "sonnet", "2026-11-01T10:00:00.000Z", {
          deletedAt: "2026-11-02T10:00:00.000Z",
        }),
        shell("claude", "haiku", null),
      ]),
    ).toEqual([]);
  });

  it("is empty without an environment and stops at the limit", () => {
    expect(recents([shell("claude", "opus", "2026-11-01T10:00:00.000Z")], null)).toEqual([]);
    const many = Array.from({ length: MAX_RECENT_MODELS + 3 }, (_, index) =>
      shell("codex", `m${index}`, `2026-11-${String(10 + index)}T10:00:00.000Z`),
    );
    expect(recents(many)).toHaveLength(MAX_RECENT_MODELS);
  });
});
