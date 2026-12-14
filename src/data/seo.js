// What search engines and AI assistants read about the page, besides the page itself: structured data
// (schema.org, as JSON-LD) and /llms.txt, a plain-text summary. Built from the same content as the page.
import { links, projects, skills } from "./content";
import { contact, site } from "./site";

// The skills as people write them (the page shows them in capitals).
const READABLE = {
  "LLM APPS": "LLM applications", "AI AGENTS": "AI agents", "MULTI-AGENT SYSTEMS": "Multi-agent systems",
  RAG: "Retrieval-augmented generation (RAG)", "PROMPT ENGINEERING": "Prompt engineering", "OPENAI API": "OpenAI API",
  PYTHON: "Python", EMBEDDINGS: "Embeddings", "VECTOR SEARCH": "Vector search", "MILVUS/ZILLIZ": "Milvus and Zilliz",
  "VOICE AI": "Voice AI", "CONVERSATIONAL AI": "Conversational AI", "KNOWLEDGE GRAPHS": "Knowledge graphs",
  "NEXT.JS": "Next.js", "NODE.JS": "Node.js", TYPESCRIPT: "TypeScript", MONGODB: "MongoDB", DOCKER: "Docker",
};
export const skillList = [...skills.skillsetOne, ...skills.skillsetTwo, ...skills.skillsetThree].map((s) => READABLE[s] ?? s);

// The same words as the statement in src/components/Journey.js.
const STATEMENT =
  "I build the layer between “we have the data” and “the system actually did something about it.” By pairing LLMs, RAG and autonomous agents with solid full-stack engineering, I turn raw data into products that think and act.";

const home = `${site.url}/`;
const id = (k) => `${site.url}/#${k}`;
const slug = (p) => p.heading.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** schema.org description of the page: who it is about, what he does, where else he is. */
export function structuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": id("website"), url: home, name: site.name, inLanguage: "en" },
      {
        "@type": "ProfilePage",
        "@id": id("page"),
        url: home,
        name: site.title,
        description: site.description,
        inLanguage: "en",
        isPartOf: { "@id": id("website") },
        mainEntity: { "@id": id("person") },
        dateModified: site.updated,
        mentions: projects.map((p) => ({ "@id": id(slug(p)) })),
      },
      {
        "@type": "Person",
        "@id": id("person"),
        name: site.name,
        givenName: "Ayush",
        familyName: "Kumar",
        url: home,
        jobTitle: "AI Engineer",
        description: site.description,
        email: `mailto:${contact.email}`,
        telephone: contact.phone,
        address: { "@type": "PostalAddress", addressCountry: "IN" },
        knowsAbout: skillList,
        sameAs: [links.github, links.linkedin],
      },
      ...projects.map((p) => ({
        "@type": "CreativeWork",
        "@id": id(slug(p)),
        name: p.heading,
        url: p.link,
        description: p.subHeading,
        contributor: { "@id": id("person") },
      })),
    ],
  };
}

/** /llms.txt (llmstxt.org): the site in plain Markdown, for AI assistants that look for it. */
export function llmsText() {
  return `# ${site.name}

> ${site.description.replace(`${site.name}, AI`, "AI")} Based in India.

This is the portfolio of ${site.name} (${home}). It plays as a 3D ride through an Indian city; every word on it is also in the page's HTML.

${STATEMENT}

Skills: ${skillList.join(", ")}.

## Projects

${projects.map((p) => `- [${p.heading}](${p.link}): ${p.subHeading}`).join("\n")}

## Elsewhere

- [GitHub](${links.github})
- [LinkedIn](${links.linkedin})
- [CV](${links.resume}): PDF on Google Drive

## Contact

- [Email](mailto:${contact.email}): ${contact.email}
- [Phone](tel:${contact.phone}): ${contact.phoneShown}
- [Contact form](${home}#contact)
`;
}
