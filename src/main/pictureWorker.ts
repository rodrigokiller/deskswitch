import type { ImageFeature, ImageLevels, ImageResult } from "../shared/imageLevels";

// The picture process: one utility process that lives as long as the app, for picture levels and the other native
// reads that take too long for the main process (the running programs Keep awake watches). Jobs run one at a time in
// arrival order, so two writes never cross on the same DDC/CI bus.
export type PictureJob =
  { action: "read"; id: string; name: string } | { action: "set"; id: string; name: string; feature: ImageFeature; value: number } | { action: "reset" } | { action: "programs" };
export type PictureReply = { req: number; value: ImageLevels | ImageResult | string[] | null } | { req: number; error: string };

let monitors: import("./native/picture").PictureMonitors | null = null;
let queue = Promise.resolve();

async function run(job: PictureJob) {
  if (job.action === "programs") return (await import("./native/system")).runningPrograms();
  monitors ??= new (await import("./native/picture")).PictureMonitors();
  if (job.action === "reset") {
    monitors.reset();
    return null;
  }
  return job.action === "read" ? monitors.read(job.id, job.name) : monitors.set(job.id, job.name, job.feature, job.value);
}

process.parentPort.on("message", ({ data }: { data: { req: number; job: PictureJob } }) => {
  const { req, job } = data;
  queue = queue.then(async () => {
    try {
      process.parentPort.postMessage({ req, value: await run(job) } satisfies PictureReply);
    } catch (error) {
      process.parentPort.postMessage({ req, error: error instanceof Error ? error.message : String(error) } satisfies PictureReply);
    }
  });
});
process.on("exit", () => monitors?.reset());
