import type { TrafficRequest } from "./traffic-requests.ts";

const requestTimeoutMilliseconds = 10_000;

export async function sendRequests(
  target: URL,
  requests: readonly TrafficRequest[],
): Promise<Map<number, number>> {
  const countsByStatus = new Map<number, number>();
  for (const request of requests) {
    const status = await sendRequest(target, request);
    countsByStatus.set(status, (countsByStatus.get(status) ?? 0) + 1);
  }
  return countsByStatus;
}

async function sendRequest(target: URL, request: TrafficRequest): Promise<number> {
  const response = await fetch(new URL(request.path, target), {
    method: request.method,
    headers: request.headers,
    body: request.body === undefined ? null : JSON.stringify(request.body),
    redirect: "error",
    signal: AbortSignal.timeout(requestTimeoutMilliseconds),
  });
  await response.arrayBuffer();
  return response.status;
}
