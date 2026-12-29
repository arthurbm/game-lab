import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { Notice } from "@lab/ui/components/manual/notice";

import { useConnectionActions } from "@/hooks/use-connection-actions";
import { m } from "@/paraglide/messages.js";

interface NoticeProps {
  /** What happens to the task in progress while there is no reading. */
  children?: React.ReactNode;
  className?: string;
  /** false where the page already offers a simulation of its own. */
  offerSimulation?: boolean;
}

const Simulate = () => {
  const { simulate } = useConnectionActions();
  return (
    <Button size="lg" variant="outline" onClick={() => simulate()}>
      {m.shell_simulate()}
    </Button>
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
    aria-live="polite"
    actions={offerSimulation ? <Simulate /> : null}
  >
    <p>{m.shell_connect_how()}</p>
    <p>{m.shell_connect_cable()}</p>
    <p>{m.shell_connect_phone()}</p>
    {children}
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
