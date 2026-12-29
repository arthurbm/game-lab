import { useControllerStore } from "@lab/controller/store";

/** Whether what is being read now is made up. Then only the screen gives orders. */
export const useIsSimulated = () =>
  useControllerStore(
    ({ connection }) =>
      connection.status === "connected" &&
      connection.info.source === "simulator"
  );
