import { useControllerStore } from "@lab/controller/store";
import { useEffect } from "react";

import { useChecksStore } from "@/stores/checks";

/** Feeds every frame to the running check, not just one per screen refresh. */
export const useChecksFeed = () => {
  useEffect(() => {
    const unsubscribe = useControllerStore.subscribe((state, previous) => {
      const { feed, interrupt, startOver } = useChecksStore.getState();
      if (
        state.connection !== previous.connection &&
        state.connection.status !== "connected"
      ) {
        interrupt("disconnect");
      }
      // A simulation that changes in place begins again from a blank frame.
      if (
        state.connection.status === "connected" &&
        state.frame.t === 0 &&
        previous.frame.t > 0
      ) {
        startOver();
      }
      if (state.frame !== previous.frame && state.frame.t > 0) {
        feed(state.frame);
      }
    });
    // A hidden tab gets its readings late, and that is not the controller's fault.
    const onVisibility = () => {
      if (document.hidden) {
        useChecksStore.getState().interrupt("hidden");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibility);
      useChecksStore.getState().cancel();
    };
  }, []);
};
