import { config } from "@/config";
import { NOTICES, searchNotices } from "@/lib/sample-notices";

export const MAX_QUESTION_LENGTH = 500;

export type AskStatus =
  "answered" | "not_found" | "redirect" | "ai_unavailable" | "invalid_citation" | "error";
export type SourcesKind = "cited" | "related";

export type AskSource = {
  notice_id: string;
  title: string;
  published_at: string;
  source_url: string;
};

export type AskResponse = {
  answer?: string;
  message?: string;
  sources?: AskSource[];
  status?: AskStatus;
  sources_kind?: SourcesKind;
  links?: { label: string; url: string }[];
  cached?: boolean;
  request_id?: string;
};

export type AskErrorKind =
  "network" | "timeout" | "validation" | "rate_limit" | "server" | "bad_response";

export class AskError extends Error {
  readonly kind: AskErrorKind;
  readonly requestId: string | undefined;

  constructor(kind: AskErrorKind, message: string, requestId?: string) {
    super(message);
    this.name = "AskError";
    this.kind = kind;
    this.requestId = requestId;
  }
}

function requestIdFrom(response: Response, body?: AskResponse): string | undefined {
  return response.headers.get("X-Request-ID") ?? body?.request_id;
}

async function readResponse(response: Response): Promise<AskResponse> {
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== "object") throw new Error("Response was not an object.");
    return body as AskResponse;
  } catch {
    throw new AskError(
      "bad_response",
      "The server returned malformed JSON.",
      requestIdFrom(response),
    );
  }
}

export async function askQuestion(question: string): Promise<AskResponse> {
  const value = question.trim();
  if (!value) throw new AskError("validation", "Please enter a question.");
  if (value.length > MAX_QUESTION_LENGTH) {
    throw new AskError(
      "validation",
      `Questions must be ${MAX_QUESTION_LENGTH} characters or fewer.`,
    );
  }

  if (config.useMock) {
    const sources = searchNotices(value).map((notice) => ({
      notice_id: notice.id,
      title: notice.title,
      published_at: notice.published,
      source_url: notice.url,
    }));
    return {
      status: "answered",
      answer: sources.length
        ? sources
            .map(
              (source) =>
                `**${source.title}**\n- ${NOTICES.find((notice) => notice.id === source.notice_id)?.excerpt ?? ""}`,
            )
            .join("\n")
        : "This is a mock answer.",
      sources,
      sources_kind: "cited",
    };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 60_000);
  try {
    let response: Response;
    try {
      response = await fetch(`${config.apiBaseUrl}/api/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: value }),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new AskError("timeout", "The server took too long to respond.");
      }
      throw new AskError("network", "Could not reach the CascadeIQ API.");
    }

    const body = await readResponse(response);
    const requestId = requestIdFrom(response, body);
    if (!response.ok) {
      if (response.status === 400 || response.status === 422) {
        throw new AskError("validation", body.message ?? "The question was rejected.", requestId);
      }
      if (response.status === 429)
        throw new AskError("rate_limit", "The server is busy. Please try again.", requestId);
      if (response.status >= 500)
        throw new AskError("server", body.message ?? "The server could not answer.", requestId);
      throw new AskError("bad_response", "The server returned an unexpected response.", requestId);
    }
    return body;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function checkHealth(): Promise<{ status: string }> {
  const response = await fetch(`${config.apiBaseUrl}/health`);
  if (!response.ok)
    throw new AskError("network", `Health check failed with HTTP ${response.status}.`);
  const body: unknown = await response.json();
  if (
    !body ||
    typeof body !== "object" ||
    typeof (body as { status?: unknown }).status !== "string"
  ) {
    throw new AskError("bad_response", "The health endpoint returned malformed JSON.");
  }
  return body as { status: string };
}
