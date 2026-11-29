import { utilityProcess, type UtilityProcess } from "electron";
import { join } from "node:path";
import type { PictureJob, PictureReply } from "./pictureWorker";
import type { ImageLevels, ImageResult } from "../shared/imageLevels";

const jobMs = 8_000;

// Starts the picture process on the first request and keeps it for the window's life. close() kills it and fails
// what is still waiting; it tolerates repeated calls. If the process dies, the next request starts a new one.
export class PictureService {
  private worker: UtilityProcess | null = null;
  private readonly waiting = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private next = 1;
  private closed = false;

  read(id: string, name: string) {
    return this.run({ action: "read", id, name }) as Promise<ImageLevels>;
  }
  set(job: Extract<PictureJob, { action: "set" }>) {
    return this.run(job) as Promise<ImageResult>;
  }
  /** Executable names of the running programs, lower case. */
  programs() {
    return this.run({ action: "programs" }) as Promise<string[]>;
  }
  /** The displays changed: drop every open monitor; the next call reopens what it needs. */
  reset() {
    if (this.worker) void this.run({ action: "reset" }).catch(() => {});
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.worker?.kill();
    this.worker = null;
    this.fail("closed");
  }

  private run(job: PictureJob): Promise<unknown> {
    if (this.closed) return Promise.reject(new Error("closed"));
    const worker = this.start();
    const req = this.next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(req);
        reject(new Error("timeout"));
      }, jobMs);
      this.waiting.set(req, { resolve, reject, timer });
      worker.postMessage({ req, job });
    });
  }

  private start() {
    if (this.worker) return this.worker;
    const worker = utilityProcess.fork(join(__dirname, "pictureWorker.js"), [], { serviceName: "DeskSwitch picture" });
    worker.on("message", (reply: PictureReply) => {
      const request = this.waiting.get(reply.req);
      if (!request) return;
      clearTimeout(request.timer);
      this.waiting.delete(reply.req);
      if ("error" in reply) request.reject(new Error(reply.error));
      else request.resolve(reply.value);
    });
    worker.once("exit", () => {
      if (this.worker === worker) this.worker = null;
      this.fail("worker-exit");
    });
    this.worker = worker;
    return worker;
  }

  private fail(reason: string) {
    for (const [req, request] of this.waiting) {
      clearTimeout(request.timer);
      request.reject(new Error(reason));
      this.waiting.delete(req);
    }
  }
}
