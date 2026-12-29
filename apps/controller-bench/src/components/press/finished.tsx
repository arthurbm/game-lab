import { Button } from "@lab/ui/components/button";
import { Effect } from "effect";
import { DownloadIcon, PrinterIcon, ZoomInIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";

import { Retest, SaveStatus } from "@/components/guided/finished";
import { SourceTag } from "@/components/source-tag";
import type { Report } from "@/diagnosis/contract";
import { describeReport } from "@/diagnosis/describe";
import { formatDateTime } from "@/diagnosis/format";
import { overallVerdict, stepsToRedo, verdictCounts } from "@/diagnosis/steps";
import { m } from "@/paraglide/messages.js";
import { engravingFile, saveFile } from "@/press/export";
import type { ExportFormat } from "@/press/export";
import { prefersStill } from "@/press/motion";
import { plateOf } from "@/press/plate";
import { useTestStore } from "@/stores/test-session";

import { Enlarged } from "./enlarged";
import { Legend, LegendLinks, PRINT_ID } from "./legend";
import { Engraving } from "./sheet";

const PULL_MS = 1600;

/** The cylinder rolls down and the print comes out behind it. */
const usePull = (
  paper: RefObject<HTMLDivElement | null>,
  cylinder: RefObject<HTMLDivElement | null>
) => {
  useEffect(() => {
    if (prefersStill()) {
      return;
    }
    const timing = { duration: PULL_MS, easing: "cubic-bezier(.4,0,.3,1)" };
    const pull = paper.current?.animate(
      [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }],
      timing
    );
    const roll = cylinder.current?.animate(
      [
        { opacity: 1, top: "0%" },
        { offset: 0.95, opacity: 1 },
        { opacity: 0, top: "100%" },
      ],
      timing
    );
    return () => {
      pull?.cancel();
      roll?.cancel();
    };
  }, [cylinder, paper]);
};

const Exports = ({
  id,
  svg,
}: {
  id: string;
  svg: RefObject<SVGSVGElement | null>;
}) => {
  const [state, setState] = useState<"busy" | "failed" | "idle">("idle");
  const save = async (format: ExportFormat) => {
    if (!svg.current) {
      return;
    }
    setState("busy");
    setState(
      await Effect.runPromise(
        Effect.match(engravingFile(svg.current, format), {
          onFailure: () => "failed" as const,
          onSuccess: (blob) => {
            saveFile(`engraving-${id}.${format}`, blob);
            return "idle" as const;
          },
        })
      )
    );
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          disabled={state === "busy"}
          onClick={() => save("png")}
        >
          <DownloadIcon data-icon="inline-start" />
          {m.press_save_png()}
        </Button>
        <Button
          size="lg"
          variant="outline"
          disabled={state === "busy"}
          onClick={() => save("svg")}
        >
          <DownloadIcon data-icon="inline-start" />
          {m.press_save_svg()}
        </Button>
        <Button size="lg" variant="outline" onClick={() => window.print()}>
          <PrinterIcon data-icon="inline-start" />
          {m.press_print()}
        </Button>
      </div>
      <p aria-live="polite" className="text-base">
        {state === "busy" ? m.press_exporting() : null}
        {state === "failed" ? (
          <span className="font-semibold text-fault">
            {m.press_export_failed()}
          </span>
        ) : null}
      </p>
    </div>
  );
};

export const PressFinished = ({ report }: { report: Report }) => {
  const reset = useTestStore((state) => state.reset);
  const [enlarged, setEnlarged] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const cylinder = useRef<HTMLDivElement>(null);
  useEffect(() => heading.current?.focus(), []);
  usePull(paper, cylinder);

  const plate = useMemo(() => plateOf(report), [report]);
  const opinion = describeReport(report);
  const overall = overallVerdict(report);
  const counts = verdictCounts(report);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const failed = stepsToRedo(
    report.results,
    report.controller.capabilities
  ).filter(({ kind }) => kind !== "rest");

  const label = m.press_print_label({
    controller: plate.controller.name,
    result: overall.label,
  });
  const text = {
    date: formatDateTime(report.createdAt),
    result: {
      detail: m.reports_approved_count({
        approved: counts.approved,
        total,
      }),
      label: overall.label,
    },
    serial: report.id,
  };

  return (
    <main className="flex flex-1 flex-col">
      <div className="grid flex-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] print:block">
        <div className="flex items-center justify-center bg-secondary p-4 sm:p-8 print:bg-transparent print:p-0">
          <div className="relative w-full max-w-[min(40rem,calc((100svh-9rem)/1.3))] min-w-72 print:max-w-none">
            <div
              ref={paper}
              id={PRINT_ID}
              className="scroll-mt-4 drop-shadow-lg print:drop-shadow-none"
            >
              <button
                type="button"
                aria-label={m.press_zoom_open()}
                aria-haspopup="dialog"
                onClick={() => setEnlarged(true)}
                className="block w-full cursor-zoom-in focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                <Engraving
                  ref={svg}
                  plate={plate}
                  label={label}
                  text={text}
                  className="block w-full print:mx-auto print:h-[250mm] print:w-auto"
                />
              </button>
            </div>
            <div
              ref={cylinder}
              aria-hidden
              className="pointer-events-none absolute inset-x-[-3%] h-7 -translate-y-1/2 border-2 border-rule bg-card opacity-0 print:hidden"
            >
              <div className="size-full hatch text-rule/50" />
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-center gap-6 border-rule p-4 max-lg:border-t sm:p-8 lg:border-l print:hidden">
          <div className="flex flex-col items-start gap-3">
            <p className="text-lg">{m.press_finished_ready()}</p>
            <h1
              ref={heading}
              tabIndex={-1}
              className="type-poster text-[clamp(2.5rem,4.6vw,4.5rem)] text-balance outline-none"
            >
              {opinion.headline}
            </h1>
            <SourceTag source={report.controller.source} />
          </div>
          <Button
            size="lg"
            variant="outline"
            aria-haspopup="dialog"
            onClick={() => setEnlarged(true)}
            className="h-11 self-start"
          >
            <ZoomInIcon data-icon="inline-start" />
            {m.press_zoom_open()}
          </Button>
          <LegendLinks plate={plate} />
          <Exports id={report.id} svg={svg} />
          <SaveStatus report={report} />
          {failed.length > 0 ? <Retest count={failed.length} /> : null}
          <div>
            <Button variant="outline" size="lg" onClick={reset}>
              {m.press_again()}
            </Button>
          </div>
        </div>
      </div>
      <Legend report={report} plate={plate} />
      {enlarged ? (
        <Enlarged onClose={() => setEnlarged(false)}>
          <Engraving
            plate={plate}
            label={label}
            text={text}
            className="block w-full"
          />
        </Enlarged>
      ) : null}
    </main>
  );
};
