import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, LockKeyhole, MessageSquareText } from "lucide-react";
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
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <header className="z-10 shrink-0 border-b border-border/80 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <MessageSquareText
                aria-hidden="true"
                className="h-[18px] w-[18px]"
                strokeWidth={2.2}
              />
            </span>
            <span className="font-display text-base font-semibold tracking-tight sm:text-lg">
              NoticeBoard Assistant
            </span>
          </div>
          {config.isDevelopment && (
            <span className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
              API: {config.apiBaseUrl}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 px-3 pb-32 pt-3 sm:px-4 sm:pt-5">
        <section
          aria-label="Chat"
          className="flex min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-card/70 shadow-xl backdrop-blur"
        >
          <div
            className="chat-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-6 sm:px-8 sm:py-8"
            aria-live="polite"
          >
            {messages.length === 0 ? (
              <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center py-8">
                <div className="mb-5 grid h-11 w-11 place-items-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                  <MessageSquareText aria-hidden="true" className="h-5 w-5" />
                </div>
                <h1 className="max-w-2xl font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
                  Ask anything about <span className="text-primary">official</span> campus notices.
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
                  Ask a question and the CascadeIQ API will answer with cited notices.
                </p>
              </div>
            ) : (
              messages.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <p className="max-w-[90%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-primary px-4 py-3 text-sm leading-6 text-primary-foreground shadow-sm sm:max-w-[80%] sm:px-5">
                      {message.text}
                    </p>
                  </div>
                ) : (
                  <div key={message.id} className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                      <MessageSquareText aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Assistant
                        message={message}
                        onRetry={() =>
                          message.question && void answer(message.id, message.question)
                        }
                      />
                    </div>
                  </div>
                ),
              )
            )}
            <div ref={endRef} />
          </div>
        </section>
      </main>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(input);
        }}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border/70 bg-background/90 shadow-[0_-12px_36px_-20px_var(--foreground)] backdrop-blur-xl"
      >
        <div className="mx-auto max-w-4xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-4 sm:pt-4">
          <div className="flex items-center gap-2 rounded-2xl border border-input bg-card p-2 shadow-lg transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/30 sm:gap-3 sm:p-2.5">
            <label htmlFor="q" className="sr-only">
              Your question
            </label>
            <input
              id="q"
              value={input}
              maxLength={MAX_QUESTION_LENGTH}
              onChange={(event) => setInput(event.target.value)}
              placeholder="e.g. When is the hall ticket released?"
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm leading-6 outline-none placeholder:text-muted-foreground/80 focus-visible:ring-0 sm:px-3"
            />
            <button
              type="submit"
              aria-label="Send"
              title="Send"
              disabled={busy || !input.trim()}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-45 sm:h-11 sm:w-11"
            >
              <ArrowUp aria-hidden="true" className="h-5 w-5" strokeWidth={2.5} />
            </button>
          </div>
          <p className="mt-2 flex items-center justify-center gap-1.5 px-1 text-center text-[11px] leading-4 text-muted-foreground sm:text-xs">
            <LockKeyhole aria-hidden="true" className="h-3 w-3 shrink-0" />
            Privacy: don't share roll numbers, phone numbers or other personal details.
          </p>
        </div>
      </form>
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
        className="max-w-3xl rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm leading-6"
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
          className="mt-3 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
      <div className="max-w-3xl space-y-3">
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
      <div className="max-w-3xl rounded-2xl border border-border bg-muted/50 p-4 text-sm leading-6">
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
      <div className="max-w-3xl space-y-3">
        <div className="rounded-2xl border border-border bg-muted/50 p-4 text-sm leading-6">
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
    <div className="max-w-3xl space-y-3">
      <AnswerBox text={response.answer} />
      <SourceCards sources={sources} related={response.sources_kind === "related"} />
      <SourceTag />
    </div>
  );
}

function AnswerBox({ text }: { text?: string | undefined }) {
  return (
    <div className="rounded-2xl border border-border/80 bg-background/80 p-4 sm:p-5">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        Answer
      </p>
      <SafeMarkdown text={text ?? "No answer was returned."} />
    </div>
  );
}

function SourceCards({ sources, related }: { sources: AskSource[]; related?: boolean }) {
  return (
    <div className="space-y-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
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
    <article className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50">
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
    if (isHttps(part)) {
      const href = part.replace(/[.,!?]+$/, "");
      const trailingPunctuation = part.slice(href.length);
      return (
        <span key={index}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            title={href}
            aria-label={`Open link: ${href}`}
            className="inline-flex max-w-full items-center text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
          >
            Open link ↗
          </a>
          {trailingPunctuation}
        </span>
      );
    }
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
          ? "rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-medium transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          : "mt-2 inline-block text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
