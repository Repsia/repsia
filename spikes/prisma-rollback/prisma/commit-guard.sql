CREATE FUNCTION repsia_refuse_commit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'repsia commit guard refused to commit a write to %', TG_TABLE_NAME
    USING ERRCODE = 'RP001';
END
$$;

DO $$
DECLARE guarded record;
BEGIN
  FOR guarded IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format(
      'CREATE CONSTRAINT TRIGGER repsia_commit_guard AFTER INSERT OR UPDATE OR DELETE ON %I '
      'DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION repsia_refuse_commit()',
      guarded.tablename
    );
  END LOOP;
END
$$;

REVOKE EXECUTE ON FUNCTION lo_creat(integer), lo_create(oid), lo_from_bytea(oid, bytea) FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO repsia_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO repsia_app;
