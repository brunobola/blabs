import { createFileRoute } from "@tanstack/react-router";

import { HistoryImportSettings } from "../fork/HistoryImportSettings";

// Fork-only (Blabs). The page explains itself when opened outside Blabs.
export const Route = createFileRoute("/_chat/settings/history-import")({
  component: HistoryImportSettings,
});
