import { SIMULATED_FAULTS } from "@lab/controller/sources/faults";
import { Button } from "@lab/ui/components/button";
import { cn } from "cn";
import { useId } from "react";

import { ControllerPicker } from "@/components/controller-picker";
import { useConnectionActions } from "@/hooks/use-connection-actions";
import { faultName, faultsOf, keepFault } from "@/lib/fault-name";
import { m } from "@/paraglide/messages.js";

/** What is being simulated, and how to change or end it. The same on every page. */
export const SimulationBar = ({ className }: { className?: string }) => {
  const { simulate, simulation, stopSimulating } = useConnectionActions();
  const faultId = useId();
  if (!simulation) {
    return null;
  }
  const { fault, model } = simulation;
  return (
    <section
      aria-label={m.shell_simulated_controller()}
      className={cn("@container border-rule bg-card text-sm", className)}
    >
      <div className="grid @4xl:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)]">
        <ControllerPicker
          name="simulated-model"
          legend={m.shell_simulated_controller()}
          value={model}
          onPick={(next) => simulate(keepFault(fault, next), next)}
          className="grid-cols-5 border-rule @max-4xl:border-b @4xl:border-r"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 max-sm:flex-1">
            <label htmlFor={faultId} className="font-semibold max-sm:sr-only">
              {m.shell_fault_pick()}
            </label>
            <select
              id={faultId}
              value={fault}
              onChange={({ target }) => {
                const next = SIMULATED_FAULTS.find((id) => id === target.value);
                simulate(next, model);
              }}
              className="h-9 min-w-0 border-2 border-rule bg-background px-2 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-ring max-sm:w-full"
            >
              {faultsOf(model).map((id) => (
                <option key={id} value={id}>
                  {faultName(id, model)}
                </option>
              ))}
            </select>
          </div>
          {stopSimulating ? (
            <Button
              variant="outline"
              size="lg"
              onClick={stopSimulating}
              className="ml-auto @4xl:order-last"
            >
              {m.shell_simulation_stop()}
            </Button>
          ) : null}
          <p className="@max-4xl:w-full">{m.shell_simulation_note()}</p>
        </div>
      </div>
    </section>
  );
};
