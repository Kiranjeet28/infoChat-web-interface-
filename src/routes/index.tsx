import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAllNotices } from "@/lib/notices.functions";
import { NOTICES, SUGGESTED, searchNotices, formatDate, type Notice } from "@/lib/sample-notices";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NoticeBoard Assistant — Ask about campus notices" },
      { name: "description", content: "Ask questions about official college notices and get answers with linked sources." },
      { property: "og:title", content: "NoticeBoard Assistant" },
      { property: "og:description", content: "Answers from official campus notices, always with sources." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Msg =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; status: "loading" | "done" | "none" | "error"; text?: string; sources?: Notice[]; question: string };

const uid = () => Math.random().toString(36).slice(2);

function Index() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const { data, isLoading } = useQuery({ queryKey: ["notices"], queryFn: () => getAllNotices(), staleTime: 5 * 60_000 });
  const live = data?.ok && data.notices.length > 0;
  const notices = live ? data!.notices : NOTICES;
  const noticesRef = useRef(notices);
  noticesRef.current = notices;
  const endRef = useRef<HTMLDivElement>(null);
  const busy = msgs.some((m) => m.role === "assistant" && m.status === "loading");

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  function answer(id: string, question: string) {
    setMsgs((m) => m.map((x) => (x.id === id ? { ...x, status: "loading" } as Msg : x)));
    setTimeout(() => {
      setMsgs((m) =>
        m.map((x) => {
          if (x.id !== id) return x;
          const sources = searchNotices(question, noticesRef.current);
          if (!sources.length) return { ...x, status: "none", sources: [] } as Msg;
          return { ...x, status: "done", sources, text: sources.map((s) => s.excerpt).join(" ") } as Msg;
        }),
      );
    }, 1200);
  }

  function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const aid = uid();
    setMsgs((m) => [...m, { id: uid(), role: "user", text: q }, { id: aid, role: "assistant", status: "loading", question: q }]);
    setInput("");
    answer(aid, q);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background bg-grid text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-primary font-display text-sm font-bold text-primary-foreground">N</span>
            <span className="font-display text-lg font-semibold">NoticeBoard Assistant</span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1fr_280px]">
        <section aria-label="Chat" className="flex min-h-[60vh] flex-col rounded-2xl border border-border bg-card/80 shadow-xl backdrop-blur">
          <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
            {msgs.length === 0 ? (
              <div className="py-6">
                <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">Ask anything about <span className="text-primary">official</span> campus notices.</h1>
                <p className="mt-3 max-w-xl text-muted-foreground">
                  I search the college's published notices — exams, fees, scholarships, holidays, hostel — and answer with links to the original notice so you can verify.
                </p>
                <p className="mt-6 text-sm font-medium">Try asking:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {SUGGESTED.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-full border border-border bg-secondary px-3 py-1.5 text-sm text-secondary-foreground transition hover:border-primary focus-visible:outline-2 focus-visible:outline-ring">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              msgs.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="flex justify-end">
                    <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground">{m.text}</p>
                  </div>
                ) : (
                  <Assistant key={m.id} m={m} onRetry={() => answer(m.id, m.question)} />
                ),
              )
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="border-t border-border p-3">
            <div className="flex gap-2">
              <label htmlFor="q" className="sr-only">Your question</label>
              <input id="q" value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. When is the hall ticket released?" className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 outline-none focus:border-primary focus:ring-2 focus:ring-ring/40" />
              <button type="submit" disabled={busy || !input.trim()} className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50">
                Send
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              🔒 Privacy: don't share roll numbers, phone numbers or other personal details. Questions are not linked to you.
            </p>
          </form>
        </section>

        <aside className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Latest notices</h2>
          {notices.slice().sort((a, b) => b.published.localeCompare(a.published)).slice(0, 4).map((n) => <SourceCard key={n.id} n={n} compact />)}
          <p className="text-xs text-muted-foreground">
            {isLoading ? "Loading notices from InfoCascade…" : live ? `Live · ${notices.length} notices from InfoCascade. No AI model connected yet.` : "Couldn't reach InfoCascade — showing sample notices."}
          </p>
        </aside>
      </main>
    </div>
  );
}

function Status({ tone, children }: { tone: "info" | "ok" | "warn" | "err"; children: React.ReactNode }) {
  const cls = { info: "bg-muted text-muted-foreground", ok: "bg-success/15 text-success", warn: "bg-warning/20 text-warning-foreground", err: "bg-destructive/10 text-destructive" }[tone];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

function Assistant({ m, onRetry }: { m: Extract<Msg, { role: "assistant" }>; onRetry: () => void }) {
  return (
    <div className="max-w-[95%] space-y-2">
      {m.status === "loading" && (
        <Status tone="info"><span className="h-2 w-2 animate-pulse rounded-full bg-primary" /> Searching notices…</Status>
      )}
      {m.status === "error" && (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <Status tone="err">Couldn't reach the server</Status>
          <p className="mt-2">The assistant is unavailable right now. You can retry, or browse the latest notices on the right.</p>
          <button onClick={onRetry} className="mt-2 rounded-md border border-border bg-background px-3 py-1 text-sm font-medium hover:border-primary">Retry</button>
        </div>
      )}
      {m.status === "none" && (
        <div className="rounded-xl border border-border bg-muted/50 p-3 text-sm">
          <Status tone="warn">No reliable source found</Status>
          <p className="mt-2">I couldn't find an official notice about this. Try different words, or check with the academic office.</p>
        </div>
      )}
      {m.status === "done" && m.sources && (
        <>
          <div className="rounded-2xl rounded-bl-sm border border-border bg-background p-4">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Answer</p>
            <p className="leading-relaxed">{m.text}</p>
          </div>
          <Status tone="ok">✓ Answer based on {m.sources.length} source{m.sources.length > 1 ? "s" : ""}</Status>
          <div className="grid gap-2 sm:grid-cols-2">
            {m.sources.map((s) => <SourceCard key={s.id} n={s} />)}
          </div>
        </>
      )}
    </div>
  );
}

function SourceCard({ n, compact }: { n: Notice; compact?: boolean }) {
  return (
    <article className="rounded-lg border border-t-2 border-border border-t-primary bg-card p-3">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="rounded bg-accent px-1.5 py-0.5 font-medium text-accent-foreground">{n.category}</span>
        <time dateTime={n.published}>{formatDate(n.published)}</time>
      </div>
      <h3 className="mt-1.5 text-sm font-semibold leading-snug">{n.title}</h3>
      {!compact && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{n.excerpt}</p>}
      <a href={n.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-medium text-primary underline-offset-2 hover:underline">
        Open official notice ↗
      </a>
    </article>
  );
}
