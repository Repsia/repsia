export interface ProviderConfiguration {
  readonly host: string;
  readonly port: number;
  readonly seed: string;
}

export function readProviderConfiguration(environment: NodeJS.ProcessEnv): ProviderConfiguration {
  return {
    host: environment["HOST"] ?? "127.0.0.1",
    port: readPort(environment["PORT"] ?? "4010"),
    seed: environment["PROVIDER_MOCK_SEED"] ?? "1",
  };
}

function readPort(value: string): number {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port > 65_535) {
    throw new Error("PORT must be a whole number between 0 and 65535");
  }
  return port;
}
