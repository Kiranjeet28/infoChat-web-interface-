import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  AskError,
  askQuestion,
  MAX_QUESTION_LENGTH,
  type AskResponse,
  type AskSource,
} from "@/api/askClient";
import { config } from "@/config";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NoticeBoard Assistant — Ask about campus notices" },
      {
        name: "description",
        content:
          "Ask questions about official college notices and get answers with linked sources.",
      },
    ],
  }),
  component: Index,
});

type Message = {
  id: string;
  role: "user" | "assistant";
  text?: string | undefined;
  question?: string | undefined;
  response?: AskResponse | undefined;
  error?: AskError | undefined;
  loading?: boolean | undefined;
  waking?: boolean | undefined;
};

const uid = () => Math.random().toString(36).slice(2);

function Index() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const busy = messages.some((message) => message.loading);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function answer(id: string, question: string) {
    busyRef.current = true;
    setMessages((items) =>
      items.map((item) =>
        item.id === id ? { ...item, loading: true, error: undefined, waking: false } : item,
      ),
    );
    const wakeTimer = window.setTimeout(() => {
      setMessages((items) =>
        items.map((item) => (item.id === id ? { ...item, waking: true } : item)),
      );
    }, 8_000);

    try {
      const response = await askQuestion(question);
      setMessages((items) =>
        items.map((item) =>
          item.id === id ? { ...item, response, loading: false, waking: false } : item,
        ),
      );
    } catch (error) {
      const askError =
        error instanceof AskError
          ? error
          : new AskError("network", "The assistant is unavailable right now.");
      setMessages((items) =>
        items.map((item) =>
          item.id === id ? { ...item, error: askError, loading: false, waking: false } : item,
        ),
      );
    } finally {
      window.clearTimeout(wakeTimer);
      busyRef.current = false;
    }
  }

  function send(text: string) {
    const question = text.trim();
    if (!question || busyRef.current || question.length > MAX_QUESTION_LENGTH) return;
    const id = uid();
    busyRef.current = true;
    setMessages((items) => [
      ...items,
      { id: uid(), role: "user", text: question },
      { id, role: "assistant", question, loading: true },
    ]);
    setInput("");
    void answer(id, question);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background bg-grid text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-primary font-display text-sm font-bold text-primary-foreground">
              N
            </span>
            <span className="font-display text-lg font-semibold">NoticeBoard Assistant</span>
          </div>
          {config.isDevelopment && (
            <span className="rounded border border-border px-2 py-1 text-xs text-muted-foreground">
              API: {config.apiBaseUrl}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 px-4 py-6">
        <section
          aria-label="Chat"
          className="flex min-h-[60vh] w-full flex-col rounded-2xl border border-border bg-card/80 shadow-xl backdrop-blur"
        >
          <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 ? (
              <div className="py-6">
                <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">
                  Ask anything about <span className="text-primary">official</span> campus notices.
                </h1>
                <p className="mt-3 max-w-xl text-muted-foreground">
                  Ask a question and the CascadeIQ API will answer with cited notices.
                </p>
              </div>
            ) : (
              messages.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground">
                      {message.text}
                    </p>
                  </div>
                ) : (
                  <Assistant
                    key={message.id}
                    message={message}
                    onRetry={() => message.question && void answer(message.id, message.question)}
                  />
                ),
              )
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              send(input);
            }}
            className="border-t border-border p-3"
          >
            <div className="flex gap-2">
              <label htmlFor="q" className="sr-only">
                Your question
              </label>
              <input
                id="q"
                value={input}
                maxLength={MAX_QUESTION_LENGTH}
                onChange={(event) => setInput(event.target.value)}
                placeholder="e.g. When is the hall ticket released?"
                className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 outline-none focus:border-primary focus:ring-2 focus:ring-ring/40"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
              >
                Send
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              🔒 Privacy: don't share roll numbers, phone numbers or other personal details.
            </p>
          </form>
        </section>
      </main>
    </div>
  );
}

function Assistant({ message, onRetry }: { message: Message; onRetry: () => void }) {
  if (message.loading) {
    return (
      <div className="space-y-2">
        <Status tone="info">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" /> Asking CascadeIQ…
        </Status>
        {message.waking && (
          <p className="text-sm text-muted-foreground">
            The server may be waking up. This can take up to a minute.
          </p>
        )}
      </div>
    );
  }

  if (message.error) {
    return (
      <div
        role="alert"
        className="max-w-[95%] rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
      >
        <Status tone="err">
          {message.error.kind === "rate_limit" ? "Too many requests" : "Couldn't reach the server"}
        </Status>
        <p className="mt-2">{message.error.message}</p>
        {message.error.requestId && (
          <p className="mt-1 text-xs text-muted-foreground">
            Request ID: {message.error.requestId}
          </p>
        )}
        <button
          onClick={onRetry}
          className="mt-2 rounded-md border border-border bg-background px-3 py-1 text-sm font-medium hover:border-primary"
        >
          Retry
        </button>
      </div>
    );
  }

  const response = message.response;
  if (!response) return null;
  const sources = response.sources ?? [];
  const status = response.status ?? "error";
  if (status === "redirect") {
    return (
      <div className="max-w-[95%] space-y-2">
        <AnswerBox text={response.answer} />
        <div className="flex flex-wrap gap-2">
          {(response.links ?? []).map((link) => (
            <SafeLink key={link.url} href={link.url} label={link.label} button />
          ))}
        </div>
        <SourceTag />
      </div>
    );
  }
  if (status === "not_found") {
    return (
      <div className="max-w-[95%] rounded-xl border border-border bg-muted/50 p-3 text-sm">
        <Status tone="warn">No reliable source found</Status>
        <p className="mt-2">
          {response.answer ?? "I couldn't find an official notice about this question."}
        </p>
        <SourceTag />
      </div>
    );
  }
  if (status === "ai_unavailable" || status === "invalid_citation" || status === "error") {
    return (
      <div className="max-w-[95%] space-y-2">
        <div className="rounded-xl border border-border bg-muted/50 p-3 text-sm">
          <Status tone="warn">
            {status === "ai_unavailable"
              ? "AI unavailable"
              : status === "invalid_citation"
                ? "Citation issue"
                : "Unable to answer"}
          </Status>
          <AnswerBox text={response.answer ?? "The assistant could not provide an answer."} />
        </div>
        <SourceCards sources={sources} related />
        <SourceTag />
      </div>
    );
  }
  return (
    <div className="max-w-[95%] space-y-2">
      <AnswerBox text={response.answer} />
      <SourceCards sources={sources} related={response.sources_kind === "related"} />
      <SourceTag />
    </div>
  );
}

function AnswerBox({ text }: { text?: string | undefined }) {
  return (
    <div className="rounded-2xl rounded-bl-sm border border-border bg-background p-4">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Answer
      </p>
      <SafeMarkdown text={text ?? "No answer was returned."} />
    </div>
  );
}

function SourceCards({ sources, related }: { sources: AskSource[]; related?: boolean }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {related ? "Related notices" : "Sources"}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {sources.map((source) => (
          <SourceCard key={source.notice_id} source={source} />
        ))}
      </div>
    </div>
  );
}

function SourceCard({ source }: { source: AskSource }) {
  const date = source.published_at
    ? new Date(source.published_at).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
  return (
    <article className="rounded-lg border border-t-2 border-border border-t-primary bg-card p-3">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Notice</span>
        <time dateTime={source.published_at}>{date}</time>
      </div>
      <h3 className="mt-1.5 text-sm font-semibold leading-snug">{source.title}</h3>
      {isHttps(source.source_url) ? (
        <SafeLink href={source.source_url} label="Open official notice ↗" />
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">Official link unavailable</p>
      )}
    </article>
  );
}

function SafeMarkdown({ text }: { text: string }) {
  return (
    <div className="space-y-1 leading-relaxed">
      {text.split(/\r?\n/).map((line, index) =>
        line.startsWith("- ") ? (
          <div key={index} className="flex gap-2">
            <span>•</span>
            <span>{renderInline(line.slice(2))}</span>
          </div>
        ) : (
          <p key={index}>{renderInline(line)}</p>
        ),
      )}
    </div>
  );
}

function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|https:\/\/[^\s)]+)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (isHttps(part))
      return (
        <a
          key={index}
          href={part.replace(/[.,!?]+$/, "")}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline"
        >
          {part}
        </a>
      );
    return <span key={index}>{part}</span>;
  });
}

function isHttps(url: string) {
  return url.startsWith("https://");
}

function SafeLink({ href, label, button }: { href: string; label: string; button?: boolean }) {
  if (!isHttps(href)) return <span className="text-sm text-muted-foreground">{label}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={
        button
          ? "rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium hover:border-primary"
          : "mt-2 inline-block text-sm font-medium text-primary underline-offset-2 hover:underline"
      }
    >
      {label}
    </a>
  );
}

function SourceTag() {
  return (
    <p className="text-xs text-muted-foreground">
      source: {config.useMock ? "mock" : "CascadeIQ API"}
    </p>
  );
}

function Status({
  tone,
  children,
}: {
  tone: "info" | "ok" | "warn" | "err";
  children: React.ReactNode;
}) {
  const cls = {
    info: "bg-muted text-muted-foreground",
    ok: "bg-success/15 text-success",
    warn: "bg-warning/20 text-warning-foreground",
    err: "bg-destructive/10 text-destructive",
  }[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}
    >
      {children}
    </span>
  );
}
