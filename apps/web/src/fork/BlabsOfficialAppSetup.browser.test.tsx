// oxlint-disable t3code/no-mock-soup-in-tests -- Fork test written before upstream banned mocks; it stubs the Blabs flavor flag and Electron, which have no in-memory layer.
import type { DesktopOfficialAppBridge, OfficialAppStatus } from "@t3tools/contracts";
import { EnvironmentId } from "@t3tools/contracts";
import { AsyncResult } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../test/render";

const state = vi.hoisted(() => ({ connect: vi.fn() }));

vi.mock("../connection/onboarding", () => ({ connectPairing: {} }));
vi.mock("../state/use-atom-command", () => ({ useAtomCommand: () => state.connect }));
vi.mock("../state/environments", () => ({ useEnvironments: () => ({ environments: [] }) }));

import { OfficialAppSetup } from "./BlabsOfficialAppSetup";

const environmentId = EnvironmentId.make("official");
const running: OfficialAppStatus = {
  state: "running",
  origin: "http://127.0.0.1:3773",
  environmentId,
  serverVersion: "0.1.14",
};

function setup(input: {
  readonly detect: OfficialAppStatus;
  readonly launch?: OfficialAppStatus;
  readonly pairing?: Awaited<ReturnType<DesktopOfficialAppBridge["createPairing"]>>;
}) {
  state.connect.mockReset();
  state.connect.mockResolvedValue(AsyncResult.success(environmentId));
  return {
    detect: vi.fn(async () => input.detect),
    launch: vi.fn(async () => input.launch ?? input.detect),
    createPairing: vi.fn(
      async () =>
        input.pairing ?? {
          state: "issued" as const,
          host: "http://127.0.0.1:3773",
          credential: "one-time",
          environmentId,
        },
    ),
    listInstalledThemes: vi.fn(async () => []),
    trashInstalledTheme: vi.fn(async () => ({ state: "not-found" as const })),
  };
}

it("pairs with the running T3 Code app through the normal pairing flow", async () => {
  const bridge = setup({ detect: running });
  await using screen = await render(<OfficialAppSetup bridge={bridge} />);

  await screen.getByRole("button", { name: "Connect to T3 Code on this PC" }).click();
  await vi.waitFor(() =>
    expect(state.connect).toHaveBeenCalledExactlyOnceWith({
      host: "http://127.0.0.1:3773",
      pairingCode: "one-time",
      expectedEnvironmentId: environmentId,
    }),
  );
  expect(bridge.launch).not.toHaveBeenCalled();
});

it("opens T3 Code first when it is closed, then connects", async () => {
  const bridge = setup({ detect: { state: "not-running" }, launch: running });
  await using screen = await render(<OfficialAppSetup bridge={bridge} />);

  await screen.getByRole("button", { name: "Open T3 Code" }).click();
  await vi.waitFor(() => expect(state.connect).toHaveBeenCalledOnce());
  expect(bridge.launch).toHaveBeenCalledOnce();
  expect(bridge.createPairing).toHaveBeenCalledOnce();
});

it("says so when T3 Code does not start, and sends no pairing", async () => {
  const bridge = setup({ detect: { state: "not-running" } });
  await using screen = await render(<OfficialAppSetup bridge={bridge} />);

  await screen.getByRole("button", { name: "Open T3 Code" }).click();
  await expect
    .element(screen.getByRole("alert"))
    .toHaveTextContent("T3 Code did not start in time. Open it yourself, then try again.");
  expect(bridge.createPairing).not.toHaveBeenCalled();
  expect(state.connect).not.toHaveBeenCalled();
});

it("points to the T3 Code download when it is not installed", async () => {
  const bridge = setup({ detect: { state: "not-installed" } });
  await using screen = await render(<OfficialAppSetup bridge={bridge} />);

  await expect
    .element(screen.getByRole("link", { name: "Download T3 Code" }))
    .toHaveAttribute("href", "https://t3.codes/download");
  expect(screen.getByRole("button").query()).toBeNull();
});

it("explains a missing t3 command without pairing", async () => {
  const bridge = setup({ detect: running, pairing: { state: "cli-missing" } });
  await using screen = await render(<OfficialAppSetup bridge={bridge} />);

  await screen.getByRole("button", { name: "Connect to T3 Code on this PC" }).click();
  await expect
    .element(screen.getByRole("alert"))
    .toHaveTextContent(
      "Could not find the t3 command that comes with T3 Code. In T3 Code, open Settings → Sharing & access and create a pairing link instead.",
    );
  expect(state.connect).not.toHaveBeenCalled();
});
