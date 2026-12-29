import { FigureCaption } from "@lab/ui/components/manual/figure-caption";

/** One numbered check: what to do on the left, its drawing on the right. */
export const CheckPlate = ({
  id,
  figure,
  title,
  caption,
  drawing,
  children,
  log,
}: {
  id: string;
  figure: string;
  title: string;
  caption: string;
  drawing: React.ReactNode;
  children: React.ReactNode;
  /** Earlier measurements, across the whole plate. */
  log?: React.ReactNode;
}) => (
  <section
    id={id}
    aria-labelledby={`${id}-title`}
    className="border-t-2 border-rule"
  >
    <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="@container flex min-w-0 flex-col gap-5 px-4 py-8 sm:px-8 lg:py-12">
        <h2
          id={`${id}-title`}
          className="type-poster text-[clamp(2.25rem,11cqw,4.5rem)] text-balance"
        >
          {title}
        </h2>
        {children}
      </div>
      <figure className="flex min-w-0 flex-col justify-between gap-4 border-rule paper-grid p-4 max-lg:border-t sm:p-8 lg:border-l">
        <div className="flex flex-1 flex-col justify-center">{drawing}</div>
        <figcaption>
          <FigureCaption figure={figure} className="w-fit bg-background pr-2">
            {caption}
          </FigureCaption>
        </figcaption>
      </figure>
    </div>
    {log}
  </section>
);

/** The numbers behind a verdict. */
export const Readings = ({
  rows,
}: {
  rows: readonly { label: string; value: string }[];
}) => (
  <dl className="flex flex-wrap gap-px border border-rule bg-rule">
    {rows.map(({ label, value }) => (
      <div
        key={label}
        className="flex flex-1 basis-34 flex-col gap-1 bg-card px-3 py-2"
      >
        <dt className="text-sm">{label}</dt>
        <dd className="mt-auto type-reading text-lg">{value}</dd>
      </div>
    ))}
  </dl>
);
