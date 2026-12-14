import localFont from "next/font/local";
import Script from "next/script";
import { Montserrat, Tilt_Neon, Yatra_One } from "next/font/google";
import "lenis/dist/lenis.css";
import "../css/site.css";
import { site } from "../data/site.mjs";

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

const { title, description } = site;
// Visits are counted with Umami (no cookies), on the live site only: never on previews or a local build.
// What is counted is in src/components/track.js; the numbers are at cloud.umami.is.
const counting = process.env.VERCEL_ENV === "production";

// Icons, the preview picture and its description are files next to this one (icon.png, apple-icon.png,
// favicon.ico, opengraph-image.jpg and .alt.txt). The structured data is in src/data/seo.js.
export const metadata = {
  metadataBase: new URL(site.url), // every address below is made absolute against this one
  title,
  description,
  applicationName: site.name,
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  openGraph: { type: "profile", firstName: "Ayush", lastName: "Kumar", url: "/", siteName: site.name, locale: "en_IN", title, description },
  twitter: { card: "summary_large_image", title, description },
  robots: { googleBot: { "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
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
