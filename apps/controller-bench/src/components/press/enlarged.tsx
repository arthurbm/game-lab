import { Button } from "@lab/ui/components/button";
import { XIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { m } from "@/paraglide/messages.js";

/**
 * The print at a readable size, to pan with a finger. The browser's own dialog
 * brings Escape, the focus trap and the way back to the button that opened it.
 */
export const Enlarged = ({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const close = () => dialog.current?.close();
  return (
    <dialog
      ref={dialog}
      aria-label={m.press_zoom_title()}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-secondary text-foreground backdrop:bg-black/60 open:flex open:flex-col print:hidden"
    >
      <div className="flex items-center justify-between gap-3 border-b-2 border-rule bg-background px-4 py-2">
        <p className="type-plate text-base">{m.press_zoom_title()}</p>
        <Button size="lg" variant="outline" onClick={close} className="h-11">
          <XIcon data-icon="inline-start" />
          {m.press_zoom_close()}
        </Button>
      </div>
      {/* Focusable, so the arrow keys move the print too. */}
      <section
        aria-label={m.press_zoom_title()}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrolling area needs focus to scroll by keyboard
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto overscroll-contain p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="mx-auto w-250 min-w-250">{children}</div>
      </section>
    </dialog>
  );
};
