// Node only: controls the mock OpenAI Responses API in the test pod. Each
// request is answered from the script for its `metadata.section`.
import { zurichDay } from "./dates.ts";
import { pod } from "./pod.ts";
import { type Section, sectionKeys } from "./sections.ts";

const mock = pod.openaiUrl;

/** A source as the model's structured output names it. */
export type ModelSource = {
  publication: string;
  title: string;
  url: string;
  /** YYYY-MM-DD */
  publishedOn: string;
};

/** A story as the model's structured output writes it. */
export type ModelStory = {
  headline: string;
  deck: string | null;
  paragraphs: string[];
  /** How uplifting the model finds it, 1-5. */
  rating: number;
  /** Only "On this day" stories have one: the year the event happened. */
  year?: number;
  sources: ModelSource[];
};

export type SectionScript = {
  stories: ModelStory[];
  /** Addresses the web search returned. Defaults to every address the stories cite. */
  searchResults?: string[];
  /** Addresses the answer's text cites as `url_citation` annotations. Defaults to none. */
  citations?: string[];
  /** How many requests for the section fail with a server error before it answers. Defaults to none. */
  failFirst?: number;
};

/** A request the server sent to `POST /v1/responses`, as its JSON body. */
export type RecordedRequest = {
  model: string;
  instructions: string;
  input: string;
  tools: { type: string; [field: string]: unknown }[];
  include: string[];
  metadata: { section: string };
  text: { format: { type: string; strict?: boolean; [field: string]: unknown } };
};

/** A source from a made-up publication, published today. */
export function modelSource(url: string, overrides: Partial<ModelSource> = {}): ModelSource {
  return {
    publication: "The Morning Courier",
    title: "A good day",
    url,
    publishedOn: zurichDay(),
    ...overrides,
  };
}

/** A story within the paper's limits, with one source of its own. */
export function modelStory(headline: string, overrides: Partial<ModelStory> = {}): ModelStory {
  const slug = headline.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    headline,
    deck: null,
    paragraphs: ["A short story for the morning paper."],
    rating: 3,
    sources: [modelSource(`https://news.example.com/${slug}`)],
    ...overrides,
  };
}

/** Answers every request for `section` with these stories and search results. */
export async function scriptSection(section: Section, script: SectionScript): Promise<void> {
  const searchResults =
    script.searchResults ?? script.stories.flatMap((story) => story.sources.map((source) => source.url));
  await control("PUT", `/scripts/${sectionKeys[section]}`, {
    stories: script.stories,
    searchResults,
    citations: script.citations ?? [],
    failFirst: script.failFirst ?? 0,
  });
}

/** Every request for `section` fails with a server error. */
export async function failSection(section: Section): Promise<void> {
  await control("PUT", `/scripts/${sectionKeys[section]}`, { fail: true });
}

/** Every request fails with a server error. */
export async function failAll(): Promise<void> {
  await control("PUT", "/scripts/*", { fail: true });
}

/** Requests wait for their answer until `releaseAnswers()`. */
export async function holdAnswers(): Promise<void> {
  await control("POST", "/hold");
}

export async function releaseAnswers(): Promise<void> {
  await control("POST", "/release");
}

/** The requests the server sent since the last reset, in arrival order. */
export async function recordedRequests(): Promise<RecordedRequest[]> {
  const response = await fetch(`${mock}/requests`);
  if (!response.ok) {
    throw new Error(`Mock OpenAI /requests failed: ${response.status}`);
  }
  return (await response.json()) as RecordedRequest[];
}

/** No scripts (every section finds no stories), no held answers, no recorded requests. */
export async function resetOpenAi(): Promise<void> {
  await control("POST", "/reset");
}

async function control(method: "POST" | "PUT", path: string, body?: object): Promise<void> {
  const response = await fetch(`${mock}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok) {
    throw new Error(`Mock OpenAI ${method} ${path} failed: ${response.status}`);
  }
}
