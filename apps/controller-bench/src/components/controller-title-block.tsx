import type { ControllerInfo } from "@lab/controller/contract";
import { TitleBlock, TitleCell } from "@lab/ui/components/manual/title-block";
import { cn } from "cn";
import { ZapIcon } from "lucide-react";

import { percent } from "@/lib/format";
import { m } from "@/paraglide/messages.js";

import { SourceTag } from "./source-tag";

const Battery = ({ battery }: { battery: ControllerInfo["battery"] }) => {
  if (!battery) {
    return m.shell_info_no_reading();
  }
  const filled = Math.round(battery.level * 10);
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      <span aria-hidden className="flex gap-0.5 border border-rule p-0.5">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn("h-2.5 w-1", i < filled ? "bg-rule" : "bg-rule/15")}
          />
        ))}
      </span>
      <span className="type-reading">{percent(battery.level)}</span>
      {battery.charging ? (
        <span className="inline-flex items-center gap-1 text-xs">
          <ZapIcon aria-hidden className="size-3" />
          {m.shell_info_charging()}
        </span>
      ) : null}
    </span>
  );
};

const CONNECTIONS = {
  bluetooth: m.shell_info_bluetooth,
  unknown: m.shell_info_unknown,
  usb: m.shell_info_usb,
};

const SOURCES = {
  gamepad: m.shell_source_gamepad,
  linux: m.shell_source_linux,
  simulator: m.shell_source_simulator,
  webhid: m.shell_source_webhid,
};

/** Hardware and firmware, when the source reports at least one of them. */
const Versions = ({ info }: { info: ControllerInfo }) =>
  info.hardwareVersion || info.firmwareVersion ? (
    <>
      <TitleCell label={m.shell_info_hardware()}>
        <span className="type-reading">{info.hardwareVersion ?? "–"}</span>
      </TitleCell>
      <TitleCell label={m.shell_info_firmware()}>
        <span className="type-reading">{info.firmwareVersion ?? "–"}</span>
      </TitleCell>
    </>
  ) : null;

/** The controller's identification, in the corner of the sheet. */
export const ControllerTitleBlock = ({
  info,
  children,
  className,
}: {
  info: ControllerInfo | null;
  /** Extra cells: date, report number. */
  children?: React.ReactNode;
  className?: string;
}) => (
  <TitleBlock className={cn("grid-cols-2", className)}>
    {children}
    <TitleCell label={m.shell_info_controller()} className="col-span-2">
      {info?.name ?? m.shell_info_none()}
    </TitleCell>
    {info ? (
      <>
        <TitleCell label={m.shell_info_source()} className="col-span-2">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {SOURCES[info.source]()}
            <SourceTag source={info.source} />
          </span>
        </TitleCell>
        <TitleCell label={m.shell_info_connection()}>
          {CONNECTIONS[info.connection]()}
        </TitleCell>
        <TitleCell label={m.shell_info_battery()}>
          <Battery battery={info.battery} />
        </TitleCell>
        <Versions info={info} />
      </>
    ) : null}
  </TitleBlock>
);
