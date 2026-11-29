import pg from "pg";

export interface ClientGate {
  permit(client: object): void;
  uninstall(): void;
}

type ClientQuery = (this: pg.Client, ...args: unknown[]) => unknown;

export function installClientGate(onRefusal: () => void): ClientGate {
  const permitted = new WeakSet();
  const prototype = pg.Client.prototype as unknown as { query: ClientQuery };
  const original = prototype.query;
  prototype.query = function gatedQuery(this: pg.Client, ...args: unknown[]) {
    if (permitted.has(this)) return original.apply(this, args);
    onRefusal();
    return refuse(args);
  };
  return {
    permit: (client) => permitted.add(client),
    uninstall: () => {
      prototype.query = original;
    },
  };
}

function refuse(args: readonly unknown[]): unknown {
  const error = new Error("repsia client gate refused a connection outside the replay scope");
  const callback = args.findLast((argument) => typeof argument === "function");
  if (callback === undefined) {
    return Promise.reject(error);
  }
  process.nextTick(callback as (error: Error) => void, error);
  return undefined;
}
