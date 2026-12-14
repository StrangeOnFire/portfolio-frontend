// Where the site lives and how to reach me. Kept apart from content.js (which imports pictures) so that
// next.config.mjs can read it too.

// The one address search engines should know. The vercel.app addresses redirect here (next.config.mjs).
export const site = {
  url: "https://injeeniyar.com",
  name: "Ayush Kumar",
  title: "Ayush Kumar | AI Engineer",
  description:
    "Ayush Kumar, AI engineer building agentic systems, LLM and RAG applications, and the full-stack products they run in.",
  // When the words on the page last changed. Search engines read it from the sitemap and the structured
  // data; change it by hand when the copy changes, not on every deploy.
  updated: "2026-12-15",
};

export const contact = {
  email: "info.ayushkumar@gmail.com",
  phone: "+917250595223",
  phoneShown: "+91 7250595223",
};
