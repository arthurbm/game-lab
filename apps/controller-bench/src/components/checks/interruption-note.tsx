import { m } from "@/paraglide/messages.js";
import { useChecksStore } from "@/stores/checks";
import type { Interruption } from "@/stores/checks";

/** Why a check stopped by itself. Goes inside a live region. */
export const InterruptionNote = ({
  check,
}: {
  check: Interruption["check"];
}) => {
  const interrupted = useChecksStore((state) => state.interrupted);
  if (interrupted?.check !== check) {
    return null;
  }
  return (
    <p className="max-w-prose border-l-4 border-signal pl-3 text-base">
      {interrupted.by === "disconnect"
        ? m.tools_interrupted_disconnect()
        : m.tools_interrupted_hidden()}
    </p>
  );
};
