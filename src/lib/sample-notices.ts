export type Notice = {
  id: string;
  title: string;
  published: string;
  category: string;
  url: string;
  excerpt: string;
  keywords: string[];
};

export const NOTICES: Notice[] = [
  { id: "n1", title: "End-Semester Examination Schedule – Autumn 2026", published: "2026-10-12", category: "Examinations", url: "https://example.edu/notices/exam-schedule-autumn-2026", excerpt: "End-semester exams run from 24 November to 9 December 2026. Hall tickets are released on the student portal one week before.", keywords: ["exam", "schedule", "end-sem", "hall ticket", "date"] },
  { id: "n2", title: "Hall Ticket Download Instructions", published: "2026-10-18", category: "Examinations", url: "https://example.edu/notices/hall-ticket", excerpt: "Hall tickets can be downloaded from 17 November. Students with pending fee dues must clear them first.", keywords: ["exam", "hall ticket", "fee", "download"] },
  { id: "n3", title: "Fee Payment Deadline Extended", published: "2026-10-05", category: "Accounts", url: "https://example.edu/notices/fee-deadline", excerpt: "The last date for semester fee payment is extended to 31 October 2026 without late fine.", keywords: ["fee", "payment", "deadline", "late fine"] },
  { id: "n4", title: "Merit Scholarship Applications Open", published: "2026-09-28", category: "Scholarships", url: "https://example.edu/notices/merit-scholarship", excerpt: "Applications for the 2026–27 merit scholarship close on 15 November. Minimum CGPA 8.0 required.", keywords: ["scholarship", "merit", "apply", "cgpa"] },
  { id: "n5", title: "Diwali Holiday Notice", published: "2026-10-20", category: "Holidays", url: "https://example.edu/notices/diwali-holiday", excerpt: "The campus remains closed from 7 to 10 November 2026 for Diwali. Classes resume 11 November.", keywords: ["holiday", "diwali", "closed", "break"] },
  { id: "n6", title: "Hostel Re-allotment for Spring Semester", published: "2026-10-15", category: "Hostel", url: "https://example.edu/notices/hostel-reallotment", excerpt: "Hostel re-allotment requests must be submitted via the hostel office by 20 November.", keywords: ["hostel", "room", "allotment"] },
];

export const SUGGESTED = [
  "When is the makeup examination?",
  "How do I fill the examination form?",
  "Is course detention registration open?",
  "Any notice about fee payment?",
];

export function searchNotices(q: string, list: Notice[] = NOTICES): Notice[] {
  const words = q.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  return list.map((n) => {
    const hay = (n.title + " " + n.keywords.join(" ")).toLowerCase();
    return { n, score: words.filter((w) => hay.includes(w)).length + (n.title.toLowerCase().includes(words.join(" ")) ? 2 : 0) };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.n);
}

export function formatDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
