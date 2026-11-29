import { describe, expect, it } from "vitest";
import { assertLocalDatabase } from "../../src/seed/local-database.ts";
import { localDatabaseUrl } from "../../src/database/local-database-url.ts";

describe("local database guard", () => {
  it.each([
    localDatabaseUrl,
    "postgresql://user:secret@localhost:5432/app",
    "postgresql://user:secret@[::1]:5432/app",
  ])("allows a loopback database", (databaseUrl) => {
    expect(() => {
      assertLocalDatabase(databaseUrl);
    }).not.toThrow();
  });

  it.each([
    "postgresql://user:secret@db.internal.example:5432/app",
    "postgresql://user:secret@127.0.0.1.example.com/app",
    "postgresql://user:secret@localhost/app?host=db.internal.example",
    "postgresql://user:secret@localhost/app?hostaddr=10.0.0.1",
    "postgresql:///app",
    "secret",
  ])("refuses any other target without revealing it", (databaseUrl) => {
    expect(() => {
      assertLocalDatabase(databaseUrl);
    }).toThrow(/^Refusing to modify a database that is not on this machine$/);
  });
});
