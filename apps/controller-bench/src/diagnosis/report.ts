import type { ControllerInfo } from "@lab/controller/contract";

import type { Report, Session } from "./contract";

const pad = (value: number) => String(value).padStart(2, "0");

/** "2026-12-28-181530", in the time zone of whoever runs the test. */
const reportId = (date: Date): string => {
  const day = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-");
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()];
  return `${day}-${time.map(pad).join("")}`;
};

export const buildReport = (
  session: Session,
  info: ControllerInfo,
  createdAt: Date
): Report => ({
  schema: 2,
  id: reportId(createdAt),
  createdAt: createdAt.toISOString(),
  controller: info,
  results: session.results,
});
