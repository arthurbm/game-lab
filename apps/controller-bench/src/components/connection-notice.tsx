import { useControllerStore } from "@lab/controller/store";
import { Notice } from "@lab/ui/components/manual/notice";

import { ControllerPicker } from "@/components/controller-picker";
import { useConnectionActions } from "@/hooks/use-connection-actions";
import { m } from "@/paraglide/messages.js";

interface NoticeProps {
  /** What happens to the task in progress while there is no reading. */
  children?: React.ReactNode;
  className?: string;
  /** false where the page already offers a simulation of its own. */
  offerSimulation?: boolean;
}

/** The bar that replaces this notice takes the focus along. */
const focusSimulation = () => {
  document
    .querySelector<HTMLElement>("input[name=simulated-model]:checked")
    ?.focus({ preventScroll: true });
};

/** Picking a controller is also what starts the simulation. */
const Simulate = () => {
  const { simulate } = useConnectionActions();
  return (
    <ControllerPicker<never>
      name="simulate"
      legend={m.shell_simulate()}
      showLegend
      labels
      value={null}
      onPick={(model) => {
        simulate("none", model);
        setTimeout(focusSimulation, 100);
      }}
      className="w-full max-w-2xl grid-cols-5 max-sm:[&_span]:text-[0.6875rem] [&>label]:justify-start [&>label]:border-y-2 [&>label]:border-rule [&>label]:py-2 max-sm:[&>label]:px-0 [&>label:first-of-type]:border-l-2 [&>label:last-of-type]:border-r-2"
    />
  );
};

const NoController = ({
  children,
  className,
  offerSimulation = true,
}: NoticeProps) => (
  <Notice
    title={m.shell_connect_title()}
    className={className}
    aside={offerSimulation ? <Simulate /> : null}
  >
    <p>{m.shell_connect_how()}</p>
    {children}
    {/* Only for whom it did not work: most visitors never need it. */}
    <details>
      <summary className="w-fit cursor-pointer py-1 font-semibold underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-ring">
        {m.shell_connect_trouble()}
      </summary>
      <ul className="mt-1 flex list-disc flex-col gap-2 pl-5">
        <li>{m.shell_connect_press()}</li>
        <li>{m.shell_connect_cable()}</li>
        <li>{m.shell_connect_phone()}</li>
      </ul>
    </details>
  </Notice>
);

const Unplugged = ({ children, className }: NoticeProps) => (
  <Notice
    kind="attention"
    title={m.shell_unplugged_title()}
    className={className}
    aria-live="polite"
  >
    <p>{m.shell_unplugged_how()}</p>
    <p>{m.shell_unplugged_wireless()}</p>
    {children}
  </Notice>
);

/** Linux only: the reader found the controller but may not open it. */
const NoPermission = ({ children, className }: NoticeProps) => (
  <Notice
    kind="danger"
    title={m.shell_permission_title()}
    className={className}
    role="alert"
  >
    <p>{m.shell_permission_how()}</p>
    <pre className="overflow-x-auto border border-rule bg-background p-3 type-reading text-sm">
      sudo usermod -aG input $USER
    </pre>
    {children}
  </Notice>
);

/** Linux only: in the browser there is no reading server to lose. */
const NoServer = ({ children, className }: NoticeProps) => (
  <Notice
    kind="danger"
    title={m.shell_server_title()}
    className={className}
    role="alert"
  >
    <p>{m.shell_server_how()}</p>
    {children}
  </Notice>
);

/** What to do when there is no reading. Shows nothing while there is one. */
export const ConnectionNotice = (props: NoticeProps) => {
  const connection = useControllerStore((state) => state.connection);
  const { source } = useConnectionActions();
  if (connection.status === "connected") {
    return null;
  }
  const reason =
    connection.status === "disconnected" ? connection.reason : null;
  if (reason === "unplugged") {
    return <Unplugged {...props} />;
  }
  if (source === "linux" && reason === "no-permission") {
    return <NoPermission {...props} />;
  }
  if (source === "linux" && reason === "server") {
    return <NoServer {...props} />;
  }
  return <NoController {...props} />;
};
