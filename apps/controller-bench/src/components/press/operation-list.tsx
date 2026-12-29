import type { Capabilities } from "@lab/controller/contract";
import { ToneMark } from "@lab/ui/components/manual/stamp";
import { cn } from "cn";

import type { SessionView } from "@/components/guided/running";
import { m } from "@/paraglide/messages.js";
import { OPERATIONS, operationStatus } from "@/press/operations";
import type { OperationStatus } from "@/press/operations";

const STATUS: Record<OperationStatus, () => string> = {
  current: m.press_status_current,
  done: m.press_status_done,
  kept: m.press_status_kept,
  pending: m.press_status_pending,
  unreadable: m.press_status_unreadable,
};

/** The five operations and where the press is. */
export const OperationList = ({
  session,
  capabilities,
}: {
  session: SessionView;
  capabilities: Capabilities;
}) => (
  <ol
    aria-label={m.press_operations()}
    className="grid border-t border-rule max-sm:grid-cols-1 sm:grid-cols-5"
  >
    {OPERATIONS.map((operation, i) => {
      const status = operationStatus(operation, session, capabilities);
      return (
        <li
          key={operation.kind}
          aria-current={status === "current" ? "step" : undefined}
          className={cn(
            "flex items-start gap-2 border-rule px-3 py-2 text-sm leading-tight not-last:border-b sm:not-last:border-r sm:not-last:border-b-0",
            status === "current" && "bg-signal text-signal-foreground"
          )}
        >
          <span className="type-reading">{i + 1}</span>
          <span className="flex min-w-0 flex-1 flex-col max-sm:flex-row max-sm:justify-between max-sm:gap-3">
            <span className="font-semibold">{operation.title()}</span>
            <span className="flex items-center gap-1">
              {status === "done" || status === "kept" ? (
                <ToneMark tone="ok" className="size-3.5 text-current" />
              ) : null}
              {status === "unreadable" ? (
                <ToneMark tone="untested" className="size-3.5 text-current" />
              ) : null}
              {STATUS[status]()}
            </span>
          </span>
        </li>
      );
    })}
  </ol>
);
