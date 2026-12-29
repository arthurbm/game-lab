import type { ControllerInfo } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { useState } from "react";

/** The current controller, or the last one: a drop does not change the page. */
export const useLastController = (): ControllerInfo | null => {
  const info = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info : null
  );
  const [last, setLast] = useState(info);
  if (info && info !== last) {
    setLast(info);
  }
  return info ?? last;
};
