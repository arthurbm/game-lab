/** Small drawings of what each tool really shows. Ink only, 64 by 64. */

const Frame = ({ children }: { children: React.ReactNode }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="size-14 shrink-0 text-rule sm:size-20"
  >
    {children}
  </svg>
);

/** The needle of a trigger. */
export const GaugeFigure = () => (
  <Frame>
    <path d="M8 46a26 26 0 0 1 48 0" />
    <path
      d="M8 46l5-2M14 31l4 4M32 24v6M50 31l-4 4M56 46l-5-2"
      strokeWidth={1.5}
    />
    <path d="M32 48L46 32" className="stroke-signal" strokeWidth={3.5} />
    <circle cx={32} cy={48} r={4} fill="currentColor" stroke="none" />
  </Frame>
);

/** A stick that does not rest at the center. */
export const TargetFigure = () => (
  <Frame>
    <circle cx={32} cy={32} r={25} />
    <circle
      cx={32}
      cy={32}
      r={10}
      strokeDasharray="3.5 2.5"
      strokeWidth={1.5}
    />
    <path d="M7 32h50M32 7v50" strokeWidth={0.75} />
    <circle cx={43} cy={24} r={5.5} className="fill-signal" />
  </Frame>
);

/** Three requests, two of them answered. */
export const RequestsFigure = () => (
  <Frame>
    <path d="M4 24h16v16H4zM24 24h16v16H24z" />
    <path d="M44 24h16v16H44z" className="fill-signal" />
    <path d="M8 32l3 3 5-6M28 32l3 3 5-6" strokeWidth={2.5} />
  </Frame>
);

/** Two sheets, side by side. */
export const ReportsFigure = () => (
  <Frame>
    <path d="M8 10h21v44H8zM35 10h21v44H35z" />
    <path d="M12 18h13M12 25h9M39 18h13M39 25h9" strokeWidth={1.5} />
    <path d="M14 38l9 9m0-9l-9 9" className="stroke-fault" strokeWidth={3} />
    <path d="M40 43l4 4 8-9" className="stroke-ok" strokeWidth={3} />
  </Frame>
);

const PETALS = Array.from({ length: 9 }, (_, index) => index * 20);

/** The rosette that the engraving press draws from a stick. */
export const RosetteFigure = () => (
  <Frame>
    {PETALS.map((angle) => (
      <ellipse
        key={angle}
        cx={32}
        cy={32}
        rx={26}
        ry={13}
        strokeWidth={0.9}
        transform={`rotate(${angle} 32 32)`}
      />
    ))}
    {PETALS.map((angle) => (
      <ellipse
        key={angle}
        cx={32}
        cy={32}
        rx={13}
        ry={5}
        strokeWidth={0.9}
        className="stroke-signal"
        transform={`rotate(${angle} 32 32)`}
      />
    ))}
  </Frame>
);
