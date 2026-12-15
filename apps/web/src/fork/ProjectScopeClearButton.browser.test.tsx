import { expect, it, vi } from "vite-plus/test";

import { render } from "../../test/render";
import { SidebarProvider } from "../components/ui/sidebar";
import { ProjectScopeClearButton } from "./ProjectScopeClearButton";

it("clears the project filter in one click, and is absent without a filter", async () => {
  const onClear = vi.fn();
  await using screen = await render(
    <SidebarProvider>
      <ProjectScopeClearButton active onClear={onClear} />
    </SidebarProvider>,
  );

  const button = screen.getByRole("button", { name: "All projects" });
  await expect.element(button).toHaveAttribute("data-project-scope-clear");
  await button.click();
  expect(onClear).toHaveBeenCalledOnce();

  await screen.rerender(
    <SidebarProvider>
      <ProjectScopeClearButton active={false} onClear={onClear} />
    </SidebarProvider>,
  );
  await expect
    .element(screen.getByRole("button", { name: "All projects" }))
    .not.toBeInTheDocument();
});
