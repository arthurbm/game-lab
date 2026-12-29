import { Notice } from "@lab/ui/components/manual/notice";

import { m } from "@/paraglide/messages.js";
import { reportStore } from "@/reports/storage";

/** Says so when this browser cannot keep reports. Nothing otherwise. */
export const HistoryNotice = () => {
  const { problem } = reportStore();
  if (!problem) {
    return null;
  }
  const blocked = problem === "blocked";
  return (
    <Notice
      kind="danger"
      role="alert"
      title={
        blocked
          ? m.reports_storage_blocked_title()
          : m.reports_storage_corrupted_title()
      }
    >
      <p>
        {blocked
          ? m.reports_storage_blocked_text()
          : m.reports_storage_corrupted_text()}
      </p>
    </Notice>
  );
};

/** What the server renders: it cannot know what this browser holds. */
export const HistoryLoading = () => (
  <main className="flex flex-1 paper-grid p-4 sm:p-8">
    <output className="text-lg">{m.reports_loading()}</output>
  </main>
);
