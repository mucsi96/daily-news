// A scripted stand-in for OpenAI's Responses API (`POST /v1/responses`) with
// the web search tool and structured output. Each request is answered from the
// script for its `metadata.section`, in the shape the real API answers with.
// The answers are synthetic. Control endpoints, for the tests only:
//   PUT  /scripts/<section>  { stories, searchResults, citations, failFirst } or { fail: true }
//                            (failFirst: how many requests fail before it answers)
//   PUT  /scripts/*          the same, for every section without its own script
//   POST /hold, /release     keep answers waiting, then send them
//   GET  /requests           the request bodies received since the last reset
//   POST /reset              no scripts, no held answers, no recorded requests
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

type Answer = { stories: unknown[]; searchResults: string[]; citations: string[]; failFirst?: number };
type Script = { fail: true } | Answer;

const port = Number(process.env.PORT ?? 8154);
const noStories: Script = { stories: [], searchResults: [], citations: [] };

let scripts = new Map<string, Script>();
let requests: unknown[] = [];
let held: Promise<void> | null = null;
let release = () => {};

function reset(): void {
  release();
  scripts = new Map();
  requests = [];
  held = null;
}

function hold(): void {
  if (!held) {
    held = new Promise((resolve) => {
      release = () => {
        held = null;
        release = () => {};
        resolve();
      };
    });
  }
}

const id = (prefix: string) => `${prefix}_${randomUUID().replaceAll("-", "")}`;

/** A completed response: one web search call, then the structured answer. */
function answer(model: string, script: Answer) {
  const text = JSON.stringify({ stories: script.stories });
  return {
    id: id("resp"),
    object: "response",
    created_at: Math.floor(Date.now() / 1000),
    status: "completed",
    error: null,
    incomplete_details: null,
    model,
    output: [
      {
        type: "web_search_call",
        id: id("ws"),
        status: "completed",
        action: {
          type: "search",
          query: "good news",
          sources: script.searchResults.map((url) => ({ type: "url", url })),
        },
      },
      {
        type: "message",
        id: id("msg"),
        status: "completed",
        role: "assistant",
        content: [
          {
            type: "output_text",
            text,
            logprobs: [],
            annotations: script.citations.map((url) => ({
              type: "url_citation",
              start_index: 0,
              end_index: text.length,
              url,
              title: "Cited page",
            })),
          },
        ],
      },
    ],
    usage: { input_tokens: 1200, output_tokens: 400, total_tokens: 1600 },
  };
}

const serverError = {
  error: {
    message: "The server had an error while processing your request.",
    type: "server_error",
    param: null,
    code: null,
  },
};

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const body = Buffer.concat(chunks).toString();
  return body ? JSON.parse(body) : {};
}

function send(response: ServerResponse, status: number, body?: unknown): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(body === undefined ? undefined : JSON.stringify(body));
}

async function respond(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const { pathname } = new URL(request.url ?? "/", "http://localhost");
  const route = `${request.method} ${pathname}`;

  if (route === "POST /v1/responses") {
    const body = (await readJson(request)) as { model?: string; metadata?: { section?: string } };
    requests.push(body);
    const section = body.metadata?.section ?? "";
    const script = scripts.get(section) ?? scripts.get("*") ?? noStories;
    await held;
    if ("fail" in script) return send(response, 500, serverError);
    if (script.failFirst) {
      script.failFirst -= 1;
      return send(response, 500, serverError);
    }
    return send(response, 200, answer(body.model ?? "", script));
  }
  if (request.method === "PUT" && pathname.startsWith("/scripts/")) {
    scripts.set(decodeURIComponent(pathname.slice("/scripts/".length)), (await readJson(request)) as Script);
    return send(response, 204);
  }
  switch (route) {
    case "GET /requests":
      return send(response, 200, requests);
    case "POST /hold":
      hold();
      return send(response, 204);
    case "POST /release":
      release();
      return send(response, 204);
    case "POST /reset":
      reset();
      return send(response, 204);
    case "GET /health":
      return send(response, 200, { status: "up" });
    default:
      return send(response, 404, { error: { message: `No route for ${route}`, type: "invalid_request_error" } });
  }
}

createServer((request, response) => {
  respond(request, response).catch((error: unknown) => {
    console.error(error);
    send(response, 500, serverError);
  });
}).listen(port, () => console.log(`Mock OpenAI listening on :${port}`));

// PID 1 in its container, so it must stop on SIGTERM itself.
process.on("SIGTERM", () => process.exit(0));
