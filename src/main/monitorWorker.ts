import type { DisplayTarget, InputReadMode, Reading } from "../shared/monitor";

import type { SwitchStatus, InputDestination } from "../shared/inputSwitch";
/** `allowed`: the inputs the owner declared for the monitor; given, the switch goes by them and not by its own list. */
export type SwitchJob = { action: "switch"; id: string; name: string; input: InputDestination; allowed?: number[] };
export type ProbeJob = { action: "probe"; id: string; name: string; mode: InputReadMode };
export type Job = { action: "list" } | ProbeJob | SwitchJob;
export type JobValue = DisplayTarget[] | Reading | SwitchStatus;
export type Outcome = { value: JobValue } | { error: string };

async function execute(job: Job): Promise<JobValue> {
  switch (job.action) {
    case "list":
      return (await import("./native/topology")).topology();
    case "probe":
      return (await import("./native/probe")).probe(job.id, job.mode, job.name);
    case "switch":
      return (await import("./native/probe")).changeInput(job.id, job.name, job.input, job.allowed);
  }
}
process.parentPort.once("message", async ({ data }: { data: Job }) => {
  try {
    const value = await execute(data);
    process.parentPort.postMessage({ value } satisfies Outcome);
  } catch (error) {
    process.parentPort.postMessage({ error: String(error) } satisfies Outcome);
  }
});
