import type { SourceId } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { cn } from "cn";

import { m } from "@/paraglide/messages.js";

/** Says when readings come from a beta source or are made up. */
export const SourceTag = ({
  source,
  className,
}: {
  source: SourceId;
  className?: string;
}) => {
  if (source === "linux") {
    return null;
  }
  const simulated = source === "simulator";
  return (
    <span
      title={simulated ? m.shell_simulation_note() : m.shell_tag_beta_hint()}
      className={cn(
        "inline-flex items-center border-2 border-rule px-1.5 py-0.5 text-xs leading-none font-semibold whitespace-nowrap",
        simulated ? "bg-signal text-signal-foreground" : "bg-card",
        className
      )}
    >
      {simulated ? m.shell_tag_simulation() : m.shell_tag_beta()}
    </span>
  );
};

/** The tag of whatever is being read now. Nothing while there is no reading. */
export const LiveSourceTag = ({ className }: { className?: string }) => {
  const source = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info.source : null
  );
  return source ? <SourceTag source={source} className={className} /> : null;
};
