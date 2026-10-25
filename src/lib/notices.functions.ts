import { createServerFn } from "@tanstack/react-start";
import type { Notice } from "./sample-notices";

const BASE = "https://infocascade-database.onrender.com/api/notices";

type Raw = { _id: string; title: string; author?: string; date?: string; url: string; htmlContent?: string; createdAt?: string };

const strip = (h = "") => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

function toNotice(r: Raw): Notice {
  const excerpt = strip(r.htmlContent);
  return {
    id: r._id,
    title: r.title.trim(),
    published: (r.createdAt ?? new Date(r.date ?? Date.now()).toISOString()).slice(0, 10),
    category: r.author ?? "notice",
    url: r.url,
    excerpt: excerpt || r.title,
    keywords: (r.title + " " + excerpt).toLowerCase().split(/\W+/).filter((w) => w.length > 2),
  };
}

export const getAllNotices = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const items: Raw[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const res = await fetch(`${BASE}?page=${page}&pageSize=50&sort=latest`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { data: { items: Raw[]; totalPages: number } };
      items.push(...json.data.items);
      totalPages = json.data.totalPages;
      page++;
    } while (page <= totalPages && page <= 20);
    return { ok: true as const, notices: items.map(toNotice) };
  } catch (e) {
    return { ok: false as const, notices: [] as Notice[], error: e instanceof Error ? e.message : "Unknown error" };
  }
});
