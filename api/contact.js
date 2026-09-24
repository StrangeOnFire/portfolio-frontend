// Vercel serverless function: emails contact-form submissions via nodemailer.
// Needs SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS. MAIL_TO is optional
// and defaults to SMTP_USER.
const nodemailer = require("nodemailer");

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

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ msg: "method not allowed" });
  }

  const { name, email, message } = req.body || {};
  if (
    !isText(name, 100) ||
    !isText(email, 200) ||
    !isEmail(email) ||
    !isText(message, 5000)
  ) {
    return res.status(400).json({ msg: "invalid form data" });
  }

  try {
    await transporter.sendMail({
      from: `"Portfolio contact form" <${process.env.SMTP_USER}>`,
      to: process.env.MAIL_TO || process.env.SMTP_USER,
      replyTo: email,
      subject: `Portfolio message from ${name.replace(/\s+/g, " ").trim()}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
    });
    return res.status(200).json({ msg: "done" });
  } catch (err) {
    console.error("failed to send contact form mail", err);
    return res.status(500).json({ msg: "could not send message" });
  }
};
