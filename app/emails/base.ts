/*
 * Building blocks of the studio's HTML emails: a white page, the content on
 * a light grey card with the logo, and contact buttons below it. Unlike the
 * site, emails are light, because most inboxes are. Email clients ignore
 * stylesheets, web fonts and SVG, so everything is tables with inline
 * styles, system fonts and PNG images (logo, icons) served by the site.
 *
 * Helpers whose parameter ends in `Html` take markup as is; every other
 * text is escaped. Anything a visitor typed must go through `escapeHtml`
 * (or `multiline`) before it reaches an `…Html` parameter.
 */

import {
  CONTACT_EMAIL,
  STUDIO_ADDRESS,
  STUDIO_PHONE,
  STUDIO_WEBSITE,
} from "../lib/contact";

const C = {
  page: "#FFFFFF",
  card: "#F3F3F1",
  cardBorder: "#E6E6E2",
  box: "#FFFFFF",
  line: "#E0E0DC",
  text: "#111111",
  secondary: "#4A4A46",
  label: "#6E6E68",
  signal: "#5CFFAB",
  signalInk: "#05271A",
  grey: "#E2E2DE",
  yes: "#0E7C45",
  no: "#B3261E",
};

const FONT = "Helvetica, Arial, sans-serif";
const LABEL = `font-family:${FONT};font-size:11px;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:${C.label};`;

/** The cube monogram, served by the site: emails can't embed SVG. */
const LOGO_URL = `${STUDIO_WEBSITE}/images/LABB_Alpha_Small.png`;

/** Line icons for the contact buttons, 60px drawn for 20px on screen. */
const iconUrl = (name: "map" | "phone" | "mail" | "web") =>
  `${STUDIO_WEBSITE}/images/email/icon-${name}.png`;

/**
 * Where "manage your booking" buttons lead. For now the home page; stage C
 * replaces it with a page for managing one booking.
 */
export const MANAGE_BOOKING_URL = STUDIO_WEBSITE;

export const MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(STUDIO_ADDRESS)}`;

export function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escaped text with its line breaks kept. */
export function multiline(text: string) {
  return escapeHtml(text).replace(/\r?\n/g, "<br>");
}

/** A `tel:` link target: Polish numbers get +48. */
export function telHref(phone: string) {
  const digits = phone.replace(/[^\d+]/g, "");
  return `tel:${digits.startsWith("+") ? digits : `+48${digits}`}`;
}

export function link(href: string, label: string) {
  return `<a href="${escapeHtml(href)}" style="color:${C.text};text-decoration:underline;">${escapeHtml(label)}</a>`;
}

/** ✓ or ✗ for a yes/no answer, readable by screen readers too. */
export function yesNo(value: boolean) {
  return value
    ? `<span role="img" aria-label="Tak" style="font-size:18px;font-weight:bold;color:${C.yes};">✓</span>`
    : `<span role="img" aria-label="Nie" style="font-size:18px;font-weight:bold;color:${C.no};">✗</span>`;
}

/** Small uppercase label above a heading, like the site's eyebrows. */
export function eyebrow(text: string) {
  return `<p style="margin:0 0 8px;${LABEL}">${escapeHtml(text)}</p>`;
}

export function heading(text: string) {
  return `<h1 style="margin:0 0 20px;font-family:${FONT};font-size:28px;line-height:34px;font-weight:bold;letter-spacing:-0.5px;color:${C.text};">${escapeHtml(text)}</h1>`;
}

export function paragraph(bodyHtml: string) {
  return `<p style="margin:0 0 16px;font-family:${FONT};font-size:15px;line-height:24px;color:${C.secondary};">${bodyHtml}</p>`;
}

/** The Rental Time, large, in a white box on the card. */
export function termBlock(label: string, term: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;background:${C.box};border:1px solid ${C.cardBorder};border-radius:12px;">
<tr><td style="padding:18px 22px;">
<p style="margin:0 0 6px;${LABEL}">${escapeHtml(label)}</p>
<p style="margin:0;font-family:${FONT};font-size:22px;line-height:30px;font-weight:bold;color:${C.text};">${escapeHtml(term)}</p>
</td></tr></table>`;
}

/**
 * A button centred on the card: `primary` in the site's green, `secondary`
 * in quiet grey.
 */
export function button(
  href: string,
  label: string,
  variant: "primary" | "secondary" = "primary",
) {
  const [bg, fg] =
    variant === "primary" ? [C.signal, C.signalInk] : [C.grey, C.text];
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 28px;">
<tr><td align="center" style="background:${bg};border-radius:7px;">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:12px;line-height:16px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${fg};text-decoration:none;">${escapeHtml(label)}</a>
</td></tr></table>`;
}

/** Label–value rows, like a spec sheet. */
export function detailTable(rows: { label: string; valueHtml: string }[]) {
  const body = rows
    .map(
      ({ label, valueHtml }) => `<tr>
<td valign="top" width="36%" style="padding:12px 16px 12px 0;border-top:1px solid ${C.line};${LABEL}">${escapeHtml(label)}</td>
<td valign="top" style="padding:12px 0;border-top:1px solid ${C.line};font-family:${FONT};font-size:15px;line-height:22px;color:${C.text};">${valueHtml}</td>
</tr>`,
    )
    .join("\n");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border-bottom:1px solid ${C.line};">
${body}
</table>`;
}

/** A contact button under the card: icon and text, one per line. */
function contactButton(
  href: string,
  icon: Parameters<typeof iconUrl>[0],
  label: string,
) {
  return `<tr><td style="padding:0 0 8px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:${C.card};border:1px solid ${C.cardBorder};border-radius:7px;">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:10px 16px;font-family:${FONT};font-size:14px;line-height:20px;color:${C.text};text-decoration:none;"><img src="${iconUrl(icon)}" width="20" height="20" alt="" style="display:inline-block;width:20px;height:20px;margin-right:10px;border:0;vertical-align:middle;"><span style="vertical-align:middle;">${escapeHtml(label)}</span></a>
</td></tr></table>
</td></tr>`;
}

function footer() {
  const site = STUDIO_WEBSITE.replace(/^https:\/\//, "");
  return `<p style="margin:0 0 12px;font-family:${FONT};font-size:13px;line-height:20px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${C.text};">LABB Studio</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
${contactButton(MAPS_URL, "map", STUDIO_ADDRESS)}
${contactButton(telHref(STUDIO_PHONE), "phone", STUDIO_PHONE)}
${contactButton(`mailto:${CONTACT_EMAIL}`, "mail", CONTACT_EMAIL)}
${contactButton(STUDIO_WEBSITE, "web", site)}
</table>`;
}

/**
 * A whole email, aligned left: the card with the logo and the content, then
 * the contact footer. `preheader` is the hidden line inboxes show next to
 * the subject.
 */
export function emailLayout({
  title,
  preheader,
  contentHtml,
}: {
  title: string;
  preheader: string;
  contentHtml: string;
}) {
  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};">
<tr><td align="left" style="padding:24px 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td style="background:${C.card};border:1px solid ${C.cardBorder};border-radius:14px;padding:32px 28px;">
<img src="${LOGO_URL}" width="140" height="140" alt="LABB Studio" style="display:block;width:140px;height:140px;margin:0 0 24px;border:0;">
${contentHtml}
</td></tr>
<tr><td style="padding:28px 4px 0;">
${footer()}
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}
