import { isLoopbackHostname } from "../network/loopback.ts";

const hostOverrides = ["host", "hostaddr"];

export function assertLocalDatabase(databaseUrl: string): void {
  if (!isLocalDatabase(databaseUrl)) {
    throw new Error("Refusing to modify a database that is not on this machine");
  }
}

function isLocalDatabase(databaseUrl: string): boolean {
  const url = URL.parse(databaseUrl);
  return (
    url !== null &&
    isLoopbackHostname(url.hostname) &&
    !hostOverrides.some((parameter) => url.searchParams.has(parameter))
  );
}
