import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { cn } from "cn";
import { useState } from "react";

import {
  useConnectionActions,
  useReadMore,
} from "@/hooks/use-connection-actions";
import { m } from "@/paraglide/messages.js";

/** What the current source leaves out, and what the visitor can do about it. */
export const SourceNote = ({ className }: { className?: string }) => {
  const { connectHid, source, stopSimulating } = useConnectionActions();
  const readMore = useReadMore();
  const [failed, setFailed] = useState(false);
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );

  const readMoreFromIt = async () => {
    setFailed(false);
    const result = await connectHid();
    setFailed(result !== "granted");
  };

  const guessed = useControllerStore(
    ({ connection }) =>
      connection.status === "connected" && connection.info.modelGuessed === true
  );

  const frame = cn(
    "flex flex-wrap items-center gap-x-4 gap-y-2 border-rule bg-card px-3 py-2 text-sm sm:px-4",
    className
  );
  if (connected && source === "simulator") {
    return (
      <div className={frame}>
        <p className="min-w-0 flex-1 basis-56">{m.shell_simulation_note()}</p>
        {stopSimulating ? (
          <Button variant="outline" size="lg" onClick={stopSimulating}>
            {m.shell_simulation_stop()}
          </Button>
        ) : null}
      </div>
    );
  }
  if (guessed) {
    return <p className={cn(frame, "max-w-none")}>{m.shell_model_guessed()}</p>;
  }
  if (!readMore) {
    return null;
  }
  return (
    <div className={frame}>
      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
        <p className="max-w-prose">
          {readMore === "available"
            ? m.shell_more_available()
            : m.shell_more_unsupported()}
        </p>
        {failed ? (
          <p role="alert" className="max-w-prose font-semibold text-fault">
            {m.shell_more_failed()}
          </p>
        ) : null}
      </div>
      {readMore === "available" ? (
        <Button variant="outline" size="lg" onClick={readMoreFromIt}>
          {m.shell_more_action()}
        </Button>
      ) : null}
    </div>
  );
};
