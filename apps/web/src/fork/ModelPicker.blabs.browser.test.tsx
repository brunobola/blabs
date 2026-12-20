// oxlint-disable t3code/no-mock-soup-in-tests -- Fork test from before upstream banned mocks: forces the Blabs desktop flag and stubs the stored recent models.
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";

import { render } from "../../test/render";
import { ProviderModelPicker } from "~/components/chat/ProviderModelPicker";
import { deriveProviderInstanceEntries } from "~/providerInstances";

const recentModels = vi.hoisted(() => ({
  current: [] as ReadonlyArray<{ instanceId: string; model: string }>,
}));

vi.mock("~/fork/modelPickerRecents", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./modelPickerRecents")>()),
  recentModelsFor: () => recentModels.current,
}));

vi.mock("~/fork/blabs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./blabs")>()),
  isBlabsDesktop: true,
}));

const entries = deriveProviderInstanceEntries(
  ["Claude Labs", "Claude Work"].map((displayName) => ({
    instanceId: ProviderInstanceId.make(displayName.toLowerCase().replace(" ", "_")),
    driver: ProviderDriverKind.make("claudeAgent"),
    displayName,
    enabled: true,
    installed: true,
    version: null,
    status: "ready" as const,
    auth: { status: "authenticated" as const },
    checkedAt: "2026-01-01T00:00:00.000Z",
    models: [{ slug: "opus", name: "Claude Opus", isCustom: false, capabilities: {} }],
    slashCommands: [],
    skills: [],
  })),
);
const options = new Map(entries.map((entry) => [entry.instanceId, entry.models]));

it("names the account beside models that share a name, and hints the keys", async () => {
  await using screen = await render(
    <ProviderModelPicker
      environmentId={null}
      activeInstanceId={entries[0]!.instanceId}
      model="opus"
      lockedProvider={null}
      instanceEntries={entries}
      modelOptionsByInstance={options}
      onInstanceModelChange={() => {}}
    />,
  );
  await screen.getByRole("button", { name: "Claude Opus", exact: true }).click();
  await userEvent.keyboard("opus");

  const rows = page.getByRole("option");
  await vi.waitFor(() => expect(rows.elements()).toHaveLength(2));
  // Visible text only: screen readers already heard the provider name before this change.
  const visibleLabels = rows.elements().map((row) =>
    Array.from(row.querySelectorAll("span:not(.sr-only)"))
      .map((span) => span.textContent)
      .filter((text) => text?.startsWith("Claude ")),
  );
  expect(visibleLabels).toEqual([["Claude Labs"], ["Claude Work"]]);

  const hints = document.querySelector("[data-blabs-picker-hints]");
  expect(hints?.textContent).toContain("Esc");
  expect(hints?.textContent).toContain("Close");
});

it("opens on Favorites and recent with the last used model tagged", async () => {
  recentModels.current = [{ instanceId: entries[1]!.instanceId, model: "opus" }];
  await using screen = await render(
    <ProviderModelPicker
      environmentId={null}
      activeInstanceId={entries[0]!.instanceId}
      model="opus"
      lockedProvider={null}
      instanceEntries={entries}
      modelOptionsByInstance={options}
      onInstanceModelChange={() => {}}
    />,
  );
  await screen.getByRole("button", { name: "Claude Opus", exact: true }).click();

  await expect
    .element(page.getByRole("button", { name: "Favorites and recent" }))
    .toHaveAttribute("aria-pressed", "true");
  const rows = page.getByRole("option");
  await vi.waitFor(() => expect(rows.elements()).toHaveLength(1));
  expect(rows.elements()[0]?.textContent).toContain("Recent");
  recentModels.current = [];
});

it("rings each account on the provider rail with the usage it has left", async () => {
  const [labs, work] = entries;
  const withUsage = [
    {
      ...labs!,
      snapshot: {
        ...labs!.snapshot,
        usageLimits: {
          checkedAt: "2026-01-01T00:00:00.000Z",
          windows: [{ id: "s", kind: "session", label: "Session", usedPercent: 70 }],
        },
      },
    },
    work!,
  ] as typeof entries;
  await using screen = await render(
    <ProviderModelPicker
      environmentId={null}
      activeInstanceId={labs!.instanceId}
      model="opus"
      lockedProvider={null}
      instanceEntries={withUsage}
      modelOptionsByInstance={options}
      onInstanceModelChange={() => {}}
    />,
  );
  await screen.getByRole("button", { name: "Claude Opus", exact: true }).click();

  const ringOf = (instanceId: string) =>
    document.querySelector(`[data-model-picker-provider="${instanceId}"] [data-blabs-usage-ring]`);
  await vi.waitFor(() => expect(ringOf(labs!.instanceId)).not.toBeNull());
  expect(ringOf(labs!.instanceId)?.getAttribute("data-blabs-usage-ring")).toBe("warning");
  // No usage reported: no ring, never a made-up full one.
  expect(ringOf(work!.instanceId)).toBeNull();
});
