// Emails contact-form submissions via nodemailer.
// Needs SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS. MAIL_TO is optional
// and defaults to SMTP_USER.
import nodemailer from "nodemailer";

export const runtime = "nodejs";

const smtpPort = Number(process.env.SMTP_PORT) || 587;

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const isText = (value, maxLength) =>
  typeof value === "string" && value.trim() !== "" && value.length <= maxLength;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const { name, email, message } = body || {};
  if (
    !isText(name, 100) ||
    !isText(email, 200) ||
    !isEmail(email) ||
    !isText(message, 5000)
  ) {
    return Response.json({ msg: "invalid form data" }, { status: 400 });
  }

  try {
    await transporter.sendMail({
      from: `"Portfolio contact form" <${process.env.SMTP_USER}>`,
      to: process.env.MAIL_TO || process.env.SMTP_USER,
      replyTo: email,
      subject: `Portfolio message from ${name.replace(/\s+/g, " ").trim()}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
    });
    return Response.json({ msg: "done" });
  } catch (err) {
    console.error("failed to send contact form mail", err);
    return Response.json({ msg: "could not send message" }, { status: 500 });
  }
}
