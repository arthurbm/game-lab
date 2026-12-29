import { Link } from "@tanstack/react-router";
import { ArrowRightIcon } from "lucide-react";

import { m } from "@/paraglide/messages.js";

import { LandingSection } from "./landing-section";
import {
  GaugeFigure,
  ReportsFigure,
  RequestsFigure,
  RosetteFigure,
  TargetFigure,
} from "./tool-figures";

const TOOLS = [
  {
    Figure: GaugeFigure,
    name: m.shell_section_bench,
    question: m.landing_tool_bench,
    to: "/bench",
  },
  {
    Figure: TargetFigure,
    name: m.tools_section,
    question: m.landing_tool_checks,
    to: "/checks",
  },
  {
    Figure: RequestsFigure,
    name: m.shell_section_test,
    question: m.landing_tool_test,
    to: "/test",
  },
  {
    Figure: ReportsFigure,
    name: m.shell_section_reports,
    question: m.landing_tool_reports,
    to: "/reports",
  },
  {
    Figure: RosetteFigure,
    name: m.press_heading,
    question: m.landing_tool_press,
    to: "/press",
  },
] as const;

/** Everything on the bench, by the question each tool answers. */
export const ToolsSection = () => (
  <LandingSection
    id="tools"
    figure="5"
    caption={m.landing_tools_caption()}
    title={m.landing_tools_title()}
    text={m.landing_tools_text()}
  >
    <ul className="border-2 border-rule bg-card lg:grid lg:grid-cols-5">
      {TOOLS.map(({ Figure, name, question, to }) => (
        <li
          key={to}
          className="border-rule not-last:border-b lg:not-last:border-r lg:not-last:border-b-0"
        >
          <Link
            to={to}
            className="group flex h-full items-center gap-4 p-3 hover:bg-accent focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring lg:flex-col lg:items-start lg:p-5"
          >
            <Figure />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 lg:gap-2">
              <span className="text-sm font-semibold text-muted-foreground lg:text-base">
                {name()}
              </span>
              <span className="type-plate text-lg text-balance">
                {question()}
              </span>
            </span>
            <ArrowRightIcon
              aria-hidden
              className="size-5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
            />
          </Link>
        </li>
      ))}
    </ul>
  </LandingSection>
);
