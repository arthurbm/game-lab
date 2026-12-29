import { formatDate } from "@/lib/format";

import { useHydrated } from "./use-hydrated";

/** Formats in UTC until the page hydrates, then in the visitor's time zone. */
export const useFormatDate = () => {
  const hydrated = useHydrated();
  return (iso: string) => formatDate(iso, hydrated ? undefined : "UTC");
};
