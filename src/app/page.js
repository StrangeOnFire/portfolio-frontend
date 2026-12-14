import Journey from "../components/Journey";
import Ride from "../components/ride/Ride";
import { structuredData } from "../data/seo";

// Only this page: a canonical set in the layout would also land on the "not found" page.
export const metadata = { alternates: { canonical: "/" } };

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData()).replace(/</g, "\\u003c") }}
      />
      <a className="skip" href="#skills" data-track="Skip the ride">Skip the ride</a>
      <Ride />
      <Journey />
      {/* Without JavaScript there is no ride: lay the page out as an ordinary one. */}
      <noscript>
        <style>{`[data-beat]{height:auto!important;--q:.4}.stage{position:relative!important}.hud,.ride,.top-sound{display:none!important}.still{display:block!important}`}</style>
      </noscript>
    </>
  );
}
