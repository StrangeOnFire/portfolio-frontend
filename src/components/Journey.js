// Every word on the site, as ordinary HTML. The 3D ride plays behind it; without the ride
// (no WebGL, reduced motion, no JavaScript) the same sections sit on still pictures of it.
import { links, projects, skills } from "../data/content";
import ContactForm from "./ContactForm";
import { contact } from "../data/site.mjs";

const allSkills = [...skills.skillsetOne, ...skills.skillsetTwo, ...skills.skillsetThree];

function Beat({ name, id, still, className = "", children }) {
  return (
    <section data-beat={name} className={`beat beat-${name} ${className}`}>
      {id && <span id={id} className="anchor" />}
      {still && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="still" src={`/world/stills/${still}.webp`} alt="" loading="lazy" decoding="async" />
      )}
      <div className="stage">{children}</div>
    </section>
  );
}

const host = (url) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

export default function Journey() {
  return (
    <main id="content">
      <Beat name="arrival">
        <picture className="poster">
          <source media="(max-aspect-ratio: 21/20)" srcSet="/world/stills/arrival-tall.webp" />
          <img src="/world/stills/arrival.webp" alt="" fetchPriority="high" />
        </picture>
        <h1 className="name">
          <span>Ayush</span> <span>Kumar</span>
        </h1>
        <div className="hero-copy fade" style={{ "--in": -0.2, "--out": 0.55 }}>
          <p className="lede">
            An <strong>AI Engineer</strong> building agents and LLM systems, shipped as full-stack
            products :)
          </p>
        </div>
      </Beat>

      <Beat name="statement" still="statement">
        <div className="statement fade" style={{ "--in": 0.06, "--out": 0.9 }}>
          <p className="kicker">Nobody’s driving. That’s the point.</p>
          <h2>
            I build the layer between <q>we have the data</q> and{" "}
            <q>the system actually did something about it.</q>
          </h2>
        </div>
      </Beat>

      <Beat name="about" still="about">
        <div className="about fade" style={{ "--in": 0.12, "--out": 0.92 }}>
          <p className="label">Profession</p>
          <h2>Agentic AI, LLM systems &amp; web apps</h2>
          <ul className="traits">
            <li>Intelligent</li>
            <li>Autonomous</li>
            <li>Context-aware</li>
            <li>Production-ready</li>
          </ul>
        </div>
      </Beat>

      <Beat name="how" id="how" still="how">
        <div className="how fade" style={{ "--in": 0.1, "--out": 0.95 }}>
          <p className="label">Maybe you’re wondering</p>
          <h2>How do I do it?</h2>
          <ol className="steps">
            <li data-step="see"><b>See</b><span>raw data</span></li>
            <li data-step="think"><b>Think</b><span>LLMs, RAG and autonomous agents</span></li>
            <li data-step="act"><b>Act</b><span>solid full-stack engineering</span></li>
          </ol>
          <p className="how-line">
            By pairing LLMs, RAG and autonomous agents with solid full-stack engineering, I turn raw
            data into products that think and act.
          </p>
        </div>
      </Beat>

      <Beat name="skills" id="skills" still="skills">
        <div className="skills fade" style={{ "--in": 0.04, "--out": 0.95 }}>
          <h2>Skills</h2>
          <ul>
            {allSkills.map((s, i) => (
              <li key={s} data-skill={i}>{s}</li>
            ))}
          </ul>
        </div>
      </Beat>

      {projects.map((p, i) => (
        <Beat key={p.heading} name={`stop${i + 1}`} id={i === 0 ? "projects" : `project-${i + 1}`} still={`stop${i + 1}`} className="beat-stop">
          <article className="stop fade" style={{ "--in": 0.2, "--out": 0.94 }}>
            <p className="plate">Stop {i + 1} of {projects.length}</p>
            <h2>{p.heading}</h2>
            <p>{p.subHeading}</p>
            <a className="btn" href={p.link} target="_blank" rel="noopener" data-track="Project link" data-track-project={p.heading}>
              {host(p.link)} <span aria-hidden="true">↗</span>
            </a>
          </article>
        </Beat>
      ))}

      <section data-beat="contact" className="beat beat-contact">
        <span id="contact" className="anchor" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="still" src="/world/stills/contact.webp" alt="" loading="lazy" decoding="async" />
        <div className="contact">
          <h2>
            <span>Interested?</span> <span>Let’s talk!</span>
          </h2>
          <p className="direct">
            or contact me at{" "}
            <a href={`mailto:${contact.email}`} data-track="Email link">{contact.email}</a>
            <a href={`tel:${contact.phone}`} data-track="Phone link">{contact.phoneShown}</a>
          </p>
          <ContactForm />
        </div>
      </section>

      <Beat name="finale" still="finale">
        <footer className="finale fade" style={{ "--in": 0.3, "--out": 9 }}>
          <p className="love">
            <span>With love</span> <span>from India</span>
          </p>
          <nav aria-label="Find me elsewhere">
            {/* rel="me": these profiles are the same person as this page */}
            <a href={links.github} target="_blank" rel="me noopener" data-track="GitHub">GitHub</a>
            <a href={links.linkedin} target="_blank" rel="me noopener" data-track="LinkedIn">LinkedIn</a>
            <a href={links.resume} target="_blank" rel="noopener" data-track="Resume" data-track-from="footer">Resume</a>
          </nav>
          <p className="drive-cta">
            <button type="button" className="btn" data-drive="finale" data-track="Take the wheel" data-track-from="finale">
              Now take the wheel <span aria-hidden="true">→</span>
            </button>
            <button type="button" className="btn btn-quiet" data-postcard="finale">Save a postcard</button>
            <span>Drive the heart yourself: scroll, keys or touch.</span>
          </p>
          <p className="copyright">
            © {new Date().getFullYear()} Ayush Kumar · <a href="/credits.txt">Credits</a>
          </p>
        </footer>
      </Beat>
    </main>
  );
}
