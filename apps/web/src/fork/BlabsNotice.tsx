import { T, useGT } from "gt-react";

import { SettingsRow, SettingsSection } from "../components/settings/settingsLayout";
import { BLABS_APP_NAME, isBlabsDesktop } from "./blabs";

// TRADEMARK.md asks a distributed fork to say prominently that it is unofficial.
const UPSTREAM_REPOSITORY_URL = "https://github.com/pingdotgg/t3code";

function BlabsNoticeText() {
  const gt = useGT();
  return (
    <>
      {gt(
        "Blabs is an unofficial fork of T3 Code. It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.",
      )}{" "}
      <T>
        Built on the open-source{" "}
        <a
          className="underline decoration-current/40 underline-offset-2 hover:text-foreground"
          href={UPSTREAM_REPOSITORY_URL}
          target="_blank"
          rel="noreferrer noopener"
        >
          T3 Code
        </a>{" "}
        by the T3 team.
      </T>
    </>
  );
}

function BlabsAboutRows() {
  const gt = useGT();
  return (
    <SettingsSection id="blabs" title={BLABS_APP_NAME}>
      <SettingsRow title={gt("Unofficial fork")} description={<BlabsNoticeText />} />
    </SettingsSection>
  );
}

/** Settings → About: the unofficial-fork notice and credit. Renders nothing outside Blabs. */
export function BlabsAboutSection() {
  return isBlabsDesktop ? <BlabsAboutRows /> : null;
}

/** The Welcome page footer line with the same notice. Renders nothing outside Blabs. */
export function BlabsWelcomeNotice() {
  return isBlabsDesktop ? (
    <p className="mt-2 text-2xs leading-relaxed text-muted-foreground/70">
      <BlabsNoticeText />
    </p>
  ) : null;
}
