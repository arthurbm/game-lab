import type { ControllerInfo } from "@lab/controller/contract";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lab/ui/components/table";

import { SourceTag } from "@/components/source-tag";
import { shortName } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

const time = (iso: string) =>
  new Intl.DateTimeFormat(getLocale(), { timeStyle: "medium" }).format(
    new Date(iso)
  );

const CONNECTIONS = {
  bluetooth: m.shell_info_bluetooth,
  unknown: m.shell_info_unknown,
  usb: m.shell_info_usb,
};

/** The last measurements of this visit, newest first. Never saved. */
export const VisitLog = <
  T extends { id: number; at: string; info: ControllerInfo },
>({
  entries,
  columns,
}: {
  entries: readonly T[];
  columns: readonly { label: string; value: (entry: T) => string }[];
}) =>
  entries.length === 0 ? null : (
    <div className="flex flex-col gap-3 border-t border-rule px-4 py-6 sm:px-8">
      <h3 className="type-plate text-base">{m.tools_log_title()}</h3>
      <Table>
        <TableHeader>
          <TableRow className="border-rule bg-secondary hover:bg-secondary">
            <TableHead className="h-8">{m.tools_log_time()}</TableHead>
            {columns.map(({ label }) => (
              <TableHead key={label} className="h-8">
                {label}
              </TableHead>
            ))}
            <TableHead className="h-8">{m.shell_info_controller()}</TableHead>
            <TableHead className="h-8">{m.shell_info_connection()}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className="type-reading">{time(entry.at)}</TableCell>
              {columns.map(({ label, value }) => (
                <TableCell key={label} className="type-reading">
                  {value(entry)}
                </TableCell>
              ))}
              <TableCell>
                <span className="flex items-center gap-2">
                  {shortName(entry.info.name)}
                  <SourceTag source={entry.info.source} />
                </span>
              </TableCell>
              <TableCell>{CONNECTIONS[entry.info.connection]()}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="max-w-prose text-sm text-muted-foreground">
        {m.tools_log_note()}
      </p>
    </div>
  );
