import pg from "pg";

type Row = Record<string, unknown>;
type PlainQuery = (this: pg.Client, text: string, values?: unknown[]) => Promise<{ rows: Row[] }>;

const queryCapturedBeforeAnyGate = pg.Client.prototype.query as unknown as PlainQuery;

export async function queryOutsideReplay(
  connectionString: string,
  text: string,
  values?: unknown[],
): Promise<Row[]> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const result = await queryCapturedBeforeAnyGate.call(client, text, values);
    return result.rows;
  } finally {
    await client.end();
  }
}
