// oxlint-disable t3code/no-mock-soup-in-tests -- Fork test written before upstream banned mocks; it stubs the Blabs flavor flag and Electron, which have no in-memory layer.
import { RegistryContext } from "@effect/atom-react";
import type {
  SessionManagerAction,
  SessionManagerRunResult,
  SessionManagerState,
} from "@t3tools/contracts";
import { AtomRegistry } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

vi.mock("./blabs", () => ({ BLABS_APP_NAME: "Blabs", isBlabsDesktop: true }));

import "~/index.css";
import { render, stubGlobal } from "../../test/render";
import { HistoryImportSettings } from "./HistoryImportSettings";

const READY: SessionManagerState = {
  kind: "ready",
  version: "0.6.0",
  status: {
    ran: true,
    level: "ok",
    officialAppRunning: true,
    officialAppVersion: "0.1.14",
    lastSync: null,
    nextSyncAt: null,
    pendingImports: 3,
    watcher: "none",
    runInProgress: false,
    lastOrganize: null,
    updateAvailable: null,
    items: [],
  },
};

const renderWith = async (
  getState: () => Promise<SessionManagerState>,
  run: (action: SessionManagerAction) => Promise<SessionManagerRunResult>,
) => {
  const stack = new AsyncDisposableStack();
  stack.use(
    stubGlobal("desktopBridge", {
      sessionManager: { getState, run, openTerminal: vi.fn() },
      getLocalEnvironmentEnabled: () => true,
      getLocalEnvironmentBootstraps: () => [],
    }),
  );
  const registry = AtomRegistry.make();
  stack.defer(() => registry.dispose());
  stack.use(
    await render(
      <RegistryContext.Provider value={registry}>
        <HistoryImportSettings />
      </RegistryContext.Provider>,
    ),
  );
  return stack;
};

it("tells how to install t3sm when it is missing", async () => {
  await using _screen = await renderWith(
    async () => ({ kind: "not-installed", installCommand: "npm i -g t3code-session-manager" }),
    vi.fn(),
  );
  await expect.element(page.getByText("npm i -g t3code-session-manager")).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Copy command" })).toBeVisible();
  await expect.element(page.getByRole("button", { name: "Import now…" })).not.toBeInTheDocument();
});

it("imports only after the dry run is shown and confirmed", async () => {
  const run = vi.fn(async (action: SessionManagerAction): Promise<SessionManagerRunResult> => ({
    kind: "done",
    action,
    partial: false,
    output: action === "syncPreview" ? "Would import 3 sessions" : "Imported 3",
    plan: null,
  }));
  await using _screen = await renderWith(async () => READY, run);

  await userEvent.click(page.getByRole("button", { name: "Import now…" }));
  await expect.element(page.getByText("Would import 3 sessions")).toBeVisible();
  expect(run.mock.calls).toEqual([["syncPreview"]]);

  await userEvent.click(
    page.getByRole("alertdialog").getByRole("button", { name: "Import", exact: true }),
  );
  await expect.element(page.getByText("Imported 3")).toBeVisible();
  expect(run.mock.calls).toEqual([["syncPreview"], ["sync"]]);
});

it("keeps Import off while the official app is closed", async () => {
  const run = vi.fn(async (): Promise<SessionManagerRunResult> => ({
    kind: "official-app-not-running",
  }));
  await using _screen = await renderWith(async () => READY, run);

  await userEvent.click(page.getByRole("button", { name: "Import now…" }));
  await expect
    .element(
      page.getByText("Open the official T3 Code app first. t3sm imports through its server."),
    )
    .toBeVisible();
  await expect
    .element(page.getByRole("alertdialog").getByRole("button", { name: "Import", exact: true }))
    .toBeDisabled();
});
