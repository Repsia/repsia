import type { PrismaClient } from "../service/client.ts";

type Resume = () => void;

export class OneScopePerTurn {
  readonly #waiting = new Map<object, Resume[]>();
  #draining = false;

  turnFor(scope: object): Promise<void> {
    return new Promise((resume) => {
      const queue = this.#waiting.get(scope) ?? [];
      queue.push(resume);
      this.#waiting.set(scope, queue);
      this.#scheduleDrain();
    });
  }

  #scheduleDrain(): void {
    if (this.#draining || this.#waiting.size === 0) return;
    this.#draining = true;
    setImmediate(() => {
      this.#draining = false;
      this.#resumeOldestScope();
      this.#scheduleDrain();
    });
  }

  #resumeOldestScope(): void {
    const [oldest] = this.#waiting;
    if (oldest === undefined) return;
    const [scope, queue] = oldest;
    this.#waiting.delete(scope);
    for (const resume of queue) resume();
  }
}

export function isolateFindUnique(
  client: PrismaClient,
  currentScope: () => object | undefined,
): PrismaClient {
  const turns = new OneScopePerTurn();
  const waitForOwnTurn = async () => {
    const scope = currentScope();
    if (scope !== undefined) await turns.turnFor(scope);
  };
  return client.$extends({
    query: {
      $allModels: {
        async findUnique({ args, query }) {
          await waitForOwnTurn();
          return query(args);
        },
        async findUniqueOrThrow({ args, query }) {
          await waitForOwnTurn();
          return query(args);
        },
      },
    },
  }) as unknown as PrismaClient;
}
