import localFont from "next/font/local";
import Script from "next/script";
import { Montserrat, Tilt_Neon, Yatra_One } from "next/font/google";
import "lenis/dist/lenis.css";
import "../css/site.css";

const display = localFont({
  src: "../assets/oldschool-grotesk-extrabold.woff2",
  weight: "800",
  variable: "--font-display",
  display: "swap",
  adjustFontFallback: "Arial",
});
const body = Montserrat({ subsets: ["latin"], variable: "--font-body", display: "swap" });
// These two are only ever painted onto signs inside the 3D world, so they load with it.
const neon = Tilt_Neon({ subsets: ["latin"], variable: "--font-neon", display: "swap", preload: false });
const hindi = Yatra_One({ subsets: ["devanagari", "latin"], weight: "400", variable: "--font-hindi", display: "swap", preload: false });

const title = "Ayush Kumar | AI Engineer";
const description =
  "Ayush Kumar, AI engineer building agentic systems, LLM and RAG applications, and the full-stack products they run in.";

// Vercel fills this in at build time; links in shared previews need a full address.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
// Visits are counted with Umami (no cookies), on the live site only: never on previews or a local build.
// What is counted is in src/components/track.js; the numbers are at cloud.umami.is.
const counting = process.env.VERCEL_ENV === "production";

export const metadata = {
  ...(site && { metadataBase: new URL(`https://${site}`) }),
  title,
  description,
  openGraph: { title, description, type: "website" },
  twitter: { card: "summary_large_image", title, description },
  icons: { icon: "/logo.png", apple: "/logo.png" },
  manifest: "/manifest.json",
};

export const viewport = {
  themeColor: "#0c1512",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      data-mode="boot"
      className={`${display.variable} ${body.variable} ${neon.variable} ${hindi.variable}`}
    >
      <body>
        {children}
        {counting && (
          <Script
            src="https://cloud.umami.is/script.js"
            data-website-id="650ef997-4c7b-47b4-8860-d5fd38aaa799"
            data-exclude-hash="true"
            data-errors="true"
          />
        )}
      </body>
    </html>
  );
}
