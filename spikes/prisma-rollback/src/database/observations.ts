import { setTimeout as delay } from "node:timers/promises";
import { queryOutsideReplay } from "./admin.ts";
import type { ScenarioDatabase } from "./postgres-server.ts";

const tables = ["customers", "orders", "order_lines", "audit_entries"];
const largeObjectsKey = "large_objects";
const observedKeys = [...tables, largeObjectsKey];

export type Fingerprint = Readonly<Record<string, string>>;

export async function fingerprintRows(database: ScenarioDatabase): Promise<Fingerprint> {
  const entries: [string, string][] = [];
  for (const table of tables) {
    const [row] = await queryOutsideReplay(
      database.adminUrl,
      `SELECT count(*) AS total, md5(coalesce(string_agg(t::text, ',' ORDER BY id), '')) AS digest
       FROM ${table} t`,
    );
    entries.push([table, `${String(row?.["total"])}:${String(row?.["digest"])}`]);
  }
  const [largeObjects] = await queryOutsideReplay(
    database.adminUrl,
    "SELECT count(*) AS total FROM pg_largeobject_metadata",
  );
  entries.push([largeObjectsKey, String(largeObjects?.["total"])]);
  return Object.fromEntries(entries);
}

export function changedTables(before: Fingerprint, after: Fingerprint): string[] {
  return observedKeys.filter((table) => before[table] !== after[table]);
}

export function describeCounts(fingerprint: Fingerprint): string {
  return observedKeys
    .map((table) => `${table}=${fingerprint[table]?.split(":")[0] ?? "?"}`)
    .join(" ");
}

export async function sequenceValue(database: ScenarioDatabase, sequence: string): Promise<number> {
  const [row] = await queryOutsideReplay(database.adminUrl, `SELECT last_value FROM ${sequence}`);
  return Number(row?.["last_value"]);
}

export async function countHeldAdvisoryLocks(database: ScenarioDatabase): Promise<number> {
  const [row] = await queryOutsideReplay(
    database.adminUrl,
    `SELECT count(*) AS total FROM pg_locks l JOIN pg_database d ON d.oid = l.database
     WHERE l.locktype = 'advisory' AND d.datname = current_database()`,
  );
  return Number(row?.["total"]);
}

export async function waitForApplicationSessionsToEnd(database: ScenarioDatabase): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const [row] = await queryOutsideReplay(
      database.adminUrl,
      `SELECT count(*) AS total FROM pg_stat_activity
       WHERE datname = current_database() AND usename = 'repsia_app'`,
    );
    if (Number(row?.["total"]) === 0) {
      return;
    }
    await delay(50);
  }
  throw new Error("Application sessions are still open, so the database cannot be judged");
}
