// Site content, formerly served from MongoDB by portfolio-backend.
import twinamicsImg from "../assets/projects/twinamics.jpg";
import bridikImg from "../assets/projects/bridik.jpg";
import ezageImg from "../assets/projects/ezage.jpg";

// Weighted roughly 70% AI / 30% full-stack: 13 AI cards, 5 full-stack cards.
export const skills = {
  skillsetOne: [
    "LLM APPS",
    "AI AGENTS",
    "MULTI-AGENT SYSTEMS",
    "RAG",
    "PROMPT ENGINEERING",
    "OPENAI API",
  ],
  skillsetTwo: [
    "PYTHON",
    "EMBEDDINGS",
    "VECTOR SEARCH",
    "MILVUS/ZILLIZ",
    "VOICE AI",
    "CONVERSATIONAL AI",
  ],
  skillsetThree: [
    "KNOWLEDGE GRAPHS",
    "NEXT.JS",
    "NODE.JS",
    "TYPESCRIPT",
    "MONGODB",
    "DOCKER",
  ],
};

export const links = {
  github: "https://github.com/StrangeOnFire",
  linkedin: "https://www.linkedin.com/in/ayush-kumar-india/",
  resume:
    "https://drive.google.com/file/d/1xBbgHRCKGWQtaa3lfrobEHdrumKIKIYF/view?usp=sharing",
};

export const projects = [
  {
    heading: "Twinamics",
    subHeading:
      "Data-to-action AI platform: digital twins, multi-agent orchestration, RAG and voice AI",
    link: "https://twinamics.com",
    imageLink: twinamicsImg.src,
  },
  {
    heading: "Bridik",
    subHeading:
      "AI career platform: OpenAI-powered skill-gap analysis and personalised action plans",
    link: "https://bridik.in",
    imageLink: bridikImg.src,
  },
  {
    heading: "Ezage",
    subHeading:
      "Influencer & brand marketplace: microservices, real-time chat and Instagram Graph API",
    link: "https://ezage.ai",
    imageLink: ezageImg.src,
  },
];
