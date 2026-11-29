import type pg from "pg";
import type { ReplayLimits, ScopeReport } from "./replay-runtime.ts";
import { SerialQueue } from "./serial-queue.ts";
import { classifyStatement, type StatementKind } from "./statement-kind.ts";

export interface Statement {
  readonly text: string;
  readonly values?: unknown[] | undefined;
}

export class ScopeViolation extends Error {}

const emptyResult = { rows: [], fields: [], rowCount: 0 } as unknown as pg.QueryResult;

export class PinnedScope {
  readonly #connection: pg.PoolClient;
  readonly #identifier: string;
  readonly #statements = new SerialQueue();
  readonly #transactionSlot = new SerialQueue();
  readonly #rejectedStatements: string[] = [];
  readonly #markLost = () => {
    this.#connectionLost = true;
  };
  #ignoredIsolationLevels = 0;
  #savepointCount = 0;
  #connectionLost = false;
  #closed = false;

  private constructor(connection: pg.PoolClient, identifier: string) {
    this.#connection = connection;
    this.#identifier = identifier;
    connection.on("error", this.#markLost);
  }

  static async open(
    connection: pg.PoolClient,
    identifier: string,
    limits: ReplayLimits,
  ): Promise<PinnedScope> {
    const scope = new PinnedScope(connection, identifier);
    try {
      await scope.#beginRolledBackTransaction(limits);
    } catch (error) {
      connection.release(true);
      throw error;
    }
    return scope;
  }

  async #beginRolledBackTransaction(limits: ReplayLimits): Promise<void> {
    const timeout = String(Math.ceil(limits.deadlineMs));
    await this.#connection.query("BEGIN");
    await this.#connection.query(`SET LOCAL statement_timeout = ${timeout}`);
    await this.#connection.query(`SET LOCAL idle_in_transaction_session_timeout = ${timeout}`);
    await this.#connection.query("SELECT set_config('repsia.scope', $1, true)", [this.#identifier]);
    await this.#connection.query("SAVEPOINT repsia_root");
  }

  runStandalone(statement: Statement): Promise<pg.QueryResult> {
    const kind = classifyStatement(statement.text);
    if (kind !== "statement") {
      return Promise.reject(this.#reject(statement.text));
    }
    return this.#statements.run(async () => {
      await this.#execute({ text: "SAVEPOINT repsia_statement" });
      try {
        return await this.#execute(statement);
      } catch (error) {
        await this.#execute({ text: "ROLLBACK TO SAVEPOINT repsia_statement" });
        throw error;
      } finally {
        await this.#execute({ text: "RELEASE SAVEPOINT repsia_statement" });
      }
    });
  }

  openTransactionSession(): TransactionSession {
    this.#assertUsable();
    this.#savepointCount += 1;
    return new TransactionSession(this, `repsia_app_${String(this.#savepointCount)}`);
  }

  acquireTransactionSlot(): Promise<() => void> {
    return this.#transactionSlot.acquire();
  }

  runInTransaction(statement: Statement): Promise<pg.QueryResult> {
    return this.#statements.run(() => this.#execute(statement));
  }

  ignoreIsolationLevel(): pg.QueryResult {
    this.#ignoredIsolationLevels += 1;
    return emptyResult;
  }

  rejectStatement(text: string): ScopeViolation {
    return this.#reject(text);
  }

  async close(): Promise<ScopeReport> {
    this.#closed = true;
    return this.#statements.run(async () => {
      const escaped = !this.#connectionLost && !(await this.#stillOwnsTransaction());
      await this.#rollbackAndRelease();
      return {
        escaped,
        connectionLost: this.#connectionLost,
        rejectedStatements: this.#rejectedStatements,
        ignoredIsolationLevels: this.#ignoredIsolationLevels,
      };
    });
  }

  async #stillOwnsTransaction(): Promise<boolean> {
    try {
      await this.#connection.query("ROLLBACK TO SAVEPOINT repsia_root");
      const marker = await this.#connection.query<{ scope: string }>(
        "SELECT current_setting('repsia.scope', true) AS scope",
      );
      return marker.rows[0]?.scope === this.#identifier;
    } catch {
      return false;
    }
  }

  async #rollbackAndRelease(): Promise<void> {
    let reusable = !this.#connectionLost;
    try {
      if (reusable) {
        await this.#connection.query("ROLLBACK");
        await this.#connection.query("SELECT pg_advisory_unlock_all()");
      }
    } catch {
      reusable = false;
    } finally {
      this.#connection.removeListener("error", this.#markLost);
      this.#connection.release(!reusable);
    }
  }

  async #execute(statement: Statement): Promise<pg.QueryResult> {
    this.#assertUsable();
    const extendedProtocolAllowsOneCommand = { ...statement, queryMode: "extended" };
    try {
      return await this.#connection.query(extendedProtocolAllowsOneCommand as pg.QueryConfig);
    } catch (error) {
      if (isMultipleCommandRefusal(error)) this.#reject(statement.text);
      throw error;
    }
  }

  #assertUsable(): void {
    if (this.#closed) {
      throw new ScopeViolation("the replay scope is closed");
    }
    if (this.#connectionLost) {
      throw new ScopeViolation("the pinned connection was lost and is never replaced");
    }
  }

  #reject(text: string): ScopeViolation {
    this.#rejectedStatements.push(text.slice(0, 60));
    return new ScopeViolation("transaction control is not allowed inside a replay scope");
  }
}

function isMultipleCommandRefusal(error: unknown): boolean {
  return error instanceof Error && error.message.includes("cannot insert multiple commands");
}

export class TransactionSession {
  readonly #scope: PinnedScope;
  readonly #savepoint: string;
  #releaseSlot: (() => void) | undefined;

  constructor(scope: PinnedScope, savepoint: string) {
    this.#scope = scope;
    this.#savepoint = savepoint;
  }

  async query(statement: Statement): Promise<pg.QueryResult> {
    const kind = classifyStatement(statement.text);
    if (kind === "begin" && this.#releaseSlot === undefined) {
      return this.#begin();
    }
    if (this.#releaseSlot === undefined) {
      throw this.#scope.rejectStatement(statement.text);
    }
    return this.#continue(kind, statement);
  }

  release(): void {
    if (this.#releaseSlot !== undefined) {
      void this.#rollback().catch(() => undefined);
    }
  }

  #continue(kind: StatementKind, statement: Statement): Promise<pg.QueryResult> {
    switch (kind) {
      case "commit":
        return this.#commit();
      case "rollback":
        return this.#rollback();
      case "isolation":
        return Promise.resolve(this.#scope.ignoreIsolationLevel());
      case "statement":
      case "nested-savepoint":
        return this.#scope.runInTransaction(statement);
      case "begin":
      case "forbidden":
        return Promise.reject(this.#scope.rejectStatement(statement.text));
    }
  }

  async #begin(): Promise<pg.QueryResult> {
    const releaseSlot = await this.#scope.acquireTransactionSlot();
    try {
      const result = await this.#scope.runInTransaction({ text: `SAVEPOINT ${this.#savepoint}` });
      this.#releaseSlot = releaseSlot;
      return result;
    } catch (error) {
      releaseSlot();
      throw error;
    }
  }

  async #commit(): Promise<pg.QueryResult> {
    const result = await this.#scope.runInTransaction({
      text: `RELEASE SAVEPOINT ${this.#savepoint}`,
    });
    this.#end();
    return result;
  }

  async #rollback(): Promise<pg.QueryResult> {
    try {
      await this.#scope.runInTransaction({ text: `ROLLBACK TO SAVEPOINT ${this.#savepoint}` });
      return await this.#scope.runInTransaction({ text: `RELEASE SAVEPOINT ${this.#savepoint}` });
    } finally {
      this.#end();
    }
  }

  #end(): void {
    this.#releaseSlot?.();
    this.#releaseSlot = undefined;
  }
}
