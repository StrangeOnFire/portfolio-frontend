"use client";

import React, { useState } from "react";
import "../css/contact.css";
import myImg from "../assets/my-img.svg";
import axios from "axios";

// ---------------------------------------------
export default function Contact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [messageSent, setMessageSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = () => {
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError("Please fill in all the fields.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid e-mail address.");
      return;
    }
    setSending(true);
    setError("");
    axios
      .post("/api/contact", {
        name,
        email,
        message,
      })
      .then(() => {
        setName("");
        setEmail("");
        setMessage("");
        setMessageSent(true);
      })
      .catch((err) => {
        console.log("some error happened while submitting form" + err);
        setError(
          err.response?.status === 400
            ? "Please check your name, e-mail and message and try again."
            : "Couldn't send your message. Please email me at info.ayushkumar@gmail.com instead."
        );
      })
      .finally(() => setSending(false));
  };

  return (
    <>
      <div className="contact bg-green" id="contact">
        <div className="contact-heading">
          <h1 className="bold gray">INTERESTED?</h1>
          <h1 className="bold gray">LET{"’"}S TALK!</h1>
        </div>

        <div className="contact-heading">
          <h2 className=" gray">or contact me at</h2>
          <a href="mailto:info.ayushkumar@gmail.com" className=" gray">
            info.ayushkumar@gmail.com
          </a>
          <span className="contact-separator gray">·</span>
          <a href="tel:+917250595223" className=" gray">
            +91 7250595223
          </a>
        </div>

        <div className="form-container" style={{ borderRadius: "50px" }}>
          <div className="form-img">
            <img src={myImg.src} alt="" />
          </div>

          {!messageSent && (
            <div className="form-text bg-gray green">
              <label>
                <h2>What's your name?</h2>
                <input
                  type="text"
                  placeholder="Ayush"
                  value={name}
                  maxLength={100}
                  onChange={(e) => setName(e.target.value)}
                  name="name"
                />
              </label>
              <label>
                <h2>What's your e-mail?</h2>
                <input
                  type="email"
                  placeholder="Your@email.here"
                  value={email}
                  maxLength={200}
                  name="email"
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                <h2>Your message-</h2>
                <textarea
                  rows={6}
                  placeholder="type here.."
                  value={message}
                  maxLength={5000}
                  name="messageToAyush"
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              <div className="form-btn-div">
                {error && <p>{error}</p>}
                <button
                  className="gray bold bg-green"
                  onClick={handleSubmit}
                  disabled={sending}
                >
                  {sending ? "SENDING..." : "SUBMIT"}
                </button>
              </div>
            </div>
          )}

          {messageSent && (
            <div className=" contactMessage-sent bold bg-gray green">
              <h4>Amazing. Thanks,</h4>
              <h4>I'll be in touch soon!</h4>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
