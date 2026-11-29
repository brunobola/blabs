import { useGT } from "gt-react";

import { SettingsRow } from "~/components/settings/settingsLayout";
import { useSearchableSetting } from "~/components/settings/settingsSearch";
import { Switch } from "~/components/ui/switch";
import { useStatusBarEnabled } from "./StatusBar";

/** Fork-only. Stored on this device, like the sidebar width. */
export function StatusBarRow() {
  const searchableSetting = useSearchableSetting();
  const [enabled, setEnabled] = useStatusBarEnabled();
  const gt = useGT();
  return (
    <SettingsRow
      {...searchableSetting("status-bar")}
      devicePreference
      description={gt(
        "A thin bar at the bottom with connections, agents that are working or need you, usage left and machine load. Right-click it to choose what it shows.",
      )}
      control={
        <Switch
          checked={enabled}
          onCheckedChange={(checked) => setEnabled(Boolean(checked))}
          aria-label={gt("Status bar")}
        />
      }
    />
  );
}
