// One DDC/CI conversation per monitor at a time, across the monitor process (inputs) and the picture process
// (brightness and contrast): two processes talking to the same screen at once spoil both answers. Each turn ends
// with the short pause DDC/CI asks for between commands. Different monitors still run side by side.
const pauseMs = 60;

export class MonitorLocks {
  private readonly tails = new Map<string, Promise<void>>();

  run<Result>(id: string, work: () => Promise<Result>): Promise<Result> {
    const result = (this.tails.get(id) ?? Promise.resolve()).then(work);
    const tail = result.then(
      () => pause(),
      () => pause(),
    );
    this.tails.set(id, tail);
    void tail.then(() => {
      if (this.tails.get(id) === tail) this.tails.delete(id);
    });
    return result;
  }
}

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, pauseMs));
