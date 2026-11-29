import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { quoteInsurance, quoteShippingRates } from "./rates.ts";
import { InvalidRequestError } from "./request-fields.ts";

const maximumBodyBytes = 64 * 1024;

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
  switch (`${request.method ?? ""} ${request.url ?? ""}`) {
    case "GET /health":
      return succeed({ status: "ok" });
    case "POST /shipping-rates":
      return succeed(quoteShippingRates(seed, await readJson(request)));
    case "POST /insurance-quotes":
      return succeed(quoteInsurance(seed, await readJson(request)));
    default:
      return { status: 404, body: { error: "not found" } };
  }
}

function succeed(body: unknown): Reply {
  return { status: 200, body };
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  return parseJson(await readBody(request));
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
