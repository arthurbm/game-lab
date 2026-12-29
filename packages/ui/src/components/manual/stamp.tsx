import { cn } from "cn";
import {
  ActivityIcon,
  CheckIcon,
  MinusIcon,
  RulerIcon,
  XIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type StampTone = "ok" | "attention" | "fault" | "offspec" | "untested";

const TONES: Record<StampTone, { text: string; icon: LucideIcon }> = {
  ok: { text: "text-ok", icon: CheckIcon },
  attention: { text: "text-attention", icon: ActivityIcon },
  fault: { text: "text-fault", icon: XIcon },
  offspec: { text: "text-offspec", icon: RulerIcon },
  untested: { text: "text-untested", icon: MinusIcon },
};

/** The result's symbol, so it never depends on color alone. */
export const ToneMark = ({
  tone,
  className,
}: {
  tone: StampTone;
  className?: string;
}) => {
  const Icon = TONES[tone].icon;
  return (
    <Icon
      aria-hidden
      strokeWidth={3}
      className={cn("size-4 shrink-0", TONES[tone].text, className)}
    />
  );
};

/** An inline verdict: symbol and text in the ink color. */
export const InlineStamp = ({
  tone,
  children,
  className,
}: {
  tone: StampTone;
  children: React.ReactNode;
  className?: string;
}) => (
  <span
    className={cn(
      "inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap",
      TONES[tone].text,
      className
    )}
  >
    <ToneMark tone={tone} />
    {children}
  </span>
);

/**
 * A rubber stamp. With `hit`, it strikes the paper on mount: change the `key`
 * to strike again.
 */
export const Stamp = ({
  tone,
  children,
  detail,
  size = "default",
  hit = false,
  className,
}: {
  tone: StampTone;
  children: React.ReactNode;
  /** A small line above the text: item, date, sheet. */
  detail?: React.ReactNode;
  size?: "default" | "lg";
  hit?: boolean;
  className?: string;
}) => {
  const { text, icon: Icon } = TONES[tone];
  return (
    <span
      data-slot="stamp"
      className={cn("inline-block -rotate-4", text, className)}
    >
      <span
        className={cn(
          "inline-flex items-center border-current bg-background/80 outline outline-current",
          size === "lg"
            ? "gap-3 border-4 px-4 py-2.5 outline-1 outline-offset-3"
            : "gap-2 border-3 px-2.5 py-1.5 outline-1 outline-offset-2",
          hit && "motion-safe:animate-stamp"
        )}
      >
        <Icon
          aria-hidden
          strokeWidth={3.5}
          className={cn("shrink-0", size === "lg" ? "size-9" : "size-5")}
        />
        <span className="flex flex-col text-left">
          {detail ? (
            <span
              className={cn(
                "font-semibold",
                size === "lg" ? "text-sm" : "text-xs"
              )}
            >
              {detail}
            </span>
          ) : null}
          <span
            className={cn(
              "type-plate uppercase",
              size === "lg" ? "text-2xl" : "text-base"
            )}
          >
            {children}
          </span>
        </span>
      </span>
    </span>
  );
};
