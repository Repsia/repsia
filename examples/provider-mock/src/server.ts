import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { quoteInsurance, quoteShippingRates } from "./rates.ts";
import { InvalidRequestError } from "./request-fields.ts";

const maximumBodyBytes = 64 * 1024;

const rateRoutes = new Map<string, (seed: string, body: unknown) => unknown>([
  ["POST /shipping-rates", quoteShippingRates],
  ["POST /insurance-quotes", quoteInsurance],
]);

interface Reply {
  readonly status: number;
  readonly body: unknown;
}

class BodyTooLargeError extends Error {}

export function createProviderServer(options: { readonly seed: string }): Server {
  return createServer((request, response) => {
    answer(options.seed, request)
      .catch(replyToFailure)
      .then((reply) => {
        send(response, reply);
      })
      .catch(() => {
        response.destroy();
      });
  });
}

async function answer(seed: string, request: IncomingMessage): Promise<Reply> {
  const route = `${request.method ?? ""} ${request.url ?? ""}`;
  if (route === "GET /health") {
    return { status: 200, body: { status: "ok" } };
  }
  const quote = rateRoutes.get(route);
  if (quote === undefined) {
    return { status: 404, body: { error: "not found" } };
  }
  return { status: 200, body: quote(seed, parseJson(await readBody(request))) };
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let receivedBytes = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    receivedBytes += chunk.length;
    if (receivedBytes <= maximumBodyBytes) {
      chunks.push(chunk);
    }
  }
  if (receivedBytes > maximumBodyBytes) {
    throw new BodyTooLargeError();
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new InvalidRequestError();
  }
}

function replyToFailure(failure: unknown): Reply {
  if (failure instanceof InvalidRequestError) {
    return { status: 400, body: { error: "invalid request" } };
  }
  if (failure instanceof BodyTooLargeError) {
    return { status: 413, body: { error: "request too large" } };
  }
  return { status: 500, body: { error: "internal error" } };
}

function send(response: ServerResponse, reply: Reply): void {
  response.writeHead(reply.status, { "content-type": "application/json" });
  response.end(JSON.stringify(reply.body));
}
