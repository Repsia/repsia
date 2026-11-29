import { localDatabaseUrl } from "../database/local-database-url.ts";
import { assertLocalDatabase } from "./local-database.ts";

assertLocalDatabase(process.env["DATABASE_URL"] ?? localDatabaseUrl);
