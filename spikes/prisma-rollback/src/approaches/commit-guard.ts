import { queryOutsideReplay } from "../database/admin.ts";

const findings = `
  WITH relations AS (
    SELECT c.oid, c.relkind, c.relowner, format('%I.%I', n.nspname, c.relname) AS name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname <> 'information_schema' AND n.nspname NOT LIKE 'pg\\_%'
  )
  SELECT 'the role is a superuser' AS problem
  FROM pg_roles WHERE rolname = current_user AND (rolsuper OR rolreplication OR rolbypassrls)
  UNION ALL
  SELECT 'triggers are disabled for this session'
  WHERE current_setting('session_replication_role') <> 'origin'
  UNION ALL
  SELECT 'the role owns ' || name
  FROM relations WHERE relkind IN ('r', 'p', 'f', 'S') AND pg_has_role(relowner, 'USAGE')
  UNION ALL
  SELECT 'the commit guard is missing on ' || name
  FROM relations
  WHERE relkind IN ('r', 'p', 'f') AND NOT EXISTS (
    SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
    WHERE t.tgrelid = relations.oid AND p.proname = 'repsia_refuse_commit'
      AND t.tgenabled IN ('O', 'A') AND t.tginitdeferred AND t.tgqual IS NULL
      AND (t.tgtype & 28) = 28)
  UNION ALL
  SELECT 'the role can truncate ' || name
  FROM relations
  WHERE CASE WHEN relkind IN ('r', 'p', 'f') THEN has_table_privilege(oid, 'TRUNCATE') END
  UNION ALL
  SELECT 'the role can set the sequence ' || name
  FROM relations
  WHERE CASE WHEN relkind = 'S' THEN has_sequence_privilege(oid, 'UPDATE') END
  UNION ALL
  SELECT 'the role can create objects in the schema ' || nspname
  FROM pg_namespace
  WHERE nspname NOT LIKE 'pg\\_%' AND has_schema_privilege(oid, 'CREATE')
  UNION ALL
  SELECT 'the role can create schemas'
  WHERE has_database_privilege(current_database(), 'CREATE')
  UNION ALL
  SELECT 'the role can create large objects'
  WHERE has_function_privilege('lo_creat(integer)', 'EXECUTE')
    OR has_function_privilege('lo_create(oid)', 'EXECUTE')
    OR has_function_privilege('lo_from_bytea(oid, bytea)', 'EXECUTE')
`;

export async function assertCommitGuard(connectionString: string): Promise<void> {
  const rows = await queryOutsideReplay(connectionString, findings);
  if (rows.length > 0) {
    const problems = rows.map((row) => String(row["problem"])).join("; ");
    throw new Error(`replay refuses to start: ${problems}`);
  }
}
