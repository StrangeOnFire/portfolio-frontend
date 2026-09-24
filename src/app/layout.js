import "lenis/dist/lenis.css";
import "../css/common.css";
import "../App.css";

export const metadata = {
  title: "Ayush Kumar | AI Engineer",
  description:
    "Ayush Kumar, AI engineer building agentic systems, LLM and RAG applications, and the full-stack products they run in.",
  icons: { icon: "/logo.png", apple: "/logo.png" },
  manifest: "/manifest.json",
};

export const viewport = {
  themeColor: "#000000",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
