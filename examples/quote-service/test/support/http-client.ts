export interface Answer {
  readonly status: number;
  readonly body: unknown;
}

export async function getJson(url: string): Promise<Answer> {
  return readAnswer(await fetch(url));
}

export async function postJson(url: string, body: unknown): Promise<Answer> {
  return readAnswer(
    await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function readAnswer(response: Response): Promise<Answer> {
  return { status: response.status, body: await response.json() };
}
