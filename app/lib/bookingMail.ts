/*
 * Sends booking emails from the studio's Gmail (GMAIL_USER), the same account
 * the /wynajem form uses. Server-only.
 */

import nodemailer from "nodemailer";
import type { Mail } from "./rezerwacja";

/** The studio's address, or null when sending isn't configured. */
export function studioAddress(): string | null {
  return process.env.GMAIL_USER?.trim() || null;
}

export async function sendBookingMail(
  mail: Mail & { to: string; replyTo: string },
) {
  const user = studioAddress();
  const pass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (!user || !pass) {
    throw new Error("GMAIL_USER / GMAIL_APP_PASSWORD nie są ustawione w .env");
  }
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
  await transporter.sendMail({
    from: `"LABB Studio" <${user}>`,
    to: mail.to,
    replyTo: mail.replyTo,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
}
