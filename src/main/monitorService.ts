import { utilityProcess } from "electron";
import { join } from "node:path";
import type { Job, Outcome, JobValue, ProbeJob, SwitchJob } from "./monitorWorker";
import { declaredWaitMs, verificationWaitMs, type SwitchStatus } from "../shared/inputSwitch";
import type { DisplayTarget, Reading } from "../shared/monitor";

export class MonitorService {
  private readonly running = new Map<string, { id?: string; promise: Promise<JobValue>; cancel: () => void }>();
  private closed = false;

  run(job: { action: "list" }): Promise<DisplayTarget[]>;
  run(job: ProbeJob): Promise<Reading>;
  run(job: SwitchJob): Promise<SwitchStatus>;
  run(job: Job): Promise<JobValue> {
    return this.dispatch(job);
  }
  private dispatch(job: Job): Promise<JobValue> {
    if (this.closed) return Promise.reject(new Error("closed"));
    const id = job.action === "list" ? undefined : job.id;
    const key = JSON.stringify([job.action, id, "name" in job ? job.name : null, "mode" in job ? job.mode : null]);
    const active = this.running.get(key);
    if (active && job.action === "switch") return Promise.reject(new Error("busy"));
    if (active) return active.promise;
    const other = id && [...this.running.values()].find((item) => item.id === id);
    if (other) return other.promise.catch(() => {}).then(() => this.dispatch(job));
    // A whole profile switches its monitors at once: past four monitor processes, the next one waits for a free slot.
    if (this.running.size >= 4) return Promise.race([...this.running.values()].map((item) => item.promise.catch(() => {}))).then(() => this.dispatch(job));
    const worker = utilityProcess.fork(join(__dirname, "monitorWorker.js"), [], { serviceName: "DeskSwitch monitor" });
    let cancel = () => {};
    const promise = new Promise<JobValue>((resolve, reject) => {
      let done = false;
      const finish = (outcome: Outcome) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.running.delete(key);
        worker.kill();
        if ("error" in outcome) reject(new Error(outcome.error));
        else resolve(outcome.value);
      };
      // A switch among declared inputs may wait for a reading first, and is read for longer afterwards.
      const verifyMs = job.action !== "switch" ? 0 : job.allowed ? declaredWaitMs + 3000 : verificationWaitMs;
      const timer = setTimeout(() => finish({ error: "timeout" }), 15000 + verifyMs);
      cancel = () => finish({ error: "closed" });
      worker.once("message", finish);
      worker.once("exit", () => finish({ error: "worker-exit" }));
      worker.once("spawn", () => worker.postMessage(job));
    });
    this.running.set(key, { id, promise, cancel });
    return promise;
  }
  close() {
    this.closed = true;
    for (const job of this.running.values()) job.cancel();
  }
}
