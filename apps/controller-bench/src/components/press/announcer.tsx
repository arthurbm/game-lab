import type { ControllerInfo } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { useEffect, useRef, useState } from "react";

import { announcements } from "@/press/announce";
import type { Moment } from "@/press/announce";
import { useTestStore } from "@/stores/test-session";

const NOTHING: Moment = { marks: [], session: null, stamped: null };
/** Old lines are already spoken. The rest only keeps the list short. */
const KEPT = 8;

/** A log, so a line that lasts a moment is still read in its turn. */
export const Announcer = ({ info }: { info: ControllerInfo }) => {
  const [lines, setLines] = useState<{ id: number; text: string }[]>([]);
  const next = useRef(0);
  useEffect(() => {
    const speak = (before: Moment, now: Moment) => {
      const { buttons } = useControllerStore.getState().frame;
      const added = announcements(before, now, {
        held: Object.values(buttons).some(Boolean),
        model: info.model,
        simulated: info.source === "simulator",
      });
      if (added.length > 0) {
        const entries = added.map((text) => {
          next.current += 1;
          return { id: next.current, text };
        });
        setLines((shown) => [...shown, ...entries].slice(-KEPT));
      }
    };
    speak(NOTHING, useTestStore.getState());
    const unsubscribe = useTestStore.subscribe((now, before) =>
      speak(before, now)
    );
    return () => {
      unsubscribe();
      setLines([]);
    };
  }, [info]);
  return (
    <div role="log" aria-live="polite" className="sr-only">
      {lines.map(({ id, text }) => (
        <p key={id}>{text}</p>
      ))}
    </div>
  );
};
