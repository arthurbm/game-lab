import { useControllerStore } from "@lab/controller/store";
import { useEffect } from "react";

import { useTestStore } from "@/stores/test-session";

/** Feeds the readings to the test. Every frame passes here, not just one per screen refresh. */
export const useTestFeed = () => {
  useEffect(() => {
    const unsubscribe = useControllerStore.subscribe((state, previous) => {
      const { feed, pause } = useTestStore.getState();
      if (
        state.connection !== previous.connection &&
        state.connection.status !== "connected"
      ) {
        pause("disconnect");
      }
      if (state.frame !== previous.frame && state.frame.t > 0) {
        feed(state.frame, previous.frame);
      }
    });
    return () => {
      unsubscribe();
      // Left the page midway: the test waits where it stopped.
      useTestStore.getState().pause("user");
    };
  }, []);
};
