export class SerialQueue {
  #tail: Promise<unknown> = Promise.resolve();

  run<Value>(task: () => Promise<Value>): Promise<Value> {
    const result = this.#tail.then(task);
    this.#tail = result.catch(() => undefined);
    return result;
  }

  acquire(): Promise<() => void> {
    const acquired = Promise.withResolvers<() => void>();
    void this.run(() => {
      const released = Promise.withResolvers<undefined>();
      acquired.resolve(() => released.resolve(undefined));
      return released.promise;
    });
    return acquired.promise;
  }
}
