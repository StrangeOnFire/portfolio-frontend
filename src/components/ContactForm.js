"use client";

import { useState } from "react";
import { track } from "./track";
import { contact } from "../data/site.mjs";

const EMAIL = contact.email;

export default function ContactForm() {
  const [state, setState] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (!data.name.trim() || !data.email.trim() || !data.message.trim()) return setError("Please fill in all the fields.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return setError("Please enter a valid e-mail address.");
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) { track("Contact form sent"); return setState("sent"); }
      track("Contact form failed", { why: res.status === 400 ? "rejected" : `server ${res.status}` });
      setState("idle");
      setError(
        res.status === 400
          ? "Please check your name, e-mail and message and try again."
          : `Couldn’t send your message. Please email me at ${EMAIL} instead.`
      );
    } catch {
      track("Contact form failed", { why: "no connection" });
      setState("idle");
      setError(`Couldn’t send your message. Please email me at ${EMAIL} instead.`);
    }
  };

  if (state === "sent")
    return (
      <div className="sent" role="status">
        <p>Amazing. Thanks,</p>
        <p>I’ll be in touch soon!</p>
      </div>
    );

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="pair">
        <label>
          <span>What’s your name?</span>
          <input name="name" type="text" autoComplete="name" maxLength={100} required />
        </label>
        <label>
          <span>What’s your e-mail?</span>
          <input name="email" type="email" autoComplete="email" maxLength={200} required />
        </label>
      </div>
      <label>
        <span>Your message</span>
        <textarea name="message" rows={3} maxLength={5000} required />
      </label>
      <p className="form-error" role="alert">{error}</p>
      <button className="btn" type="submit" disabled={state === "sending"}>
        {state === "sending" ? "Sending…" : "Submit"}
      </button>
    </form>
  );
}
