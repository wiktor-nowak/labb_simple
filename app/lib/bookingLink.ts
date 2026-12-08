/*
 * Signed links to the page that manages one booking, sent in the emails.
 * Whoever holds a link may act on that booking in its role: the studio
 * approves, rejects or cancels; the client cancels or changes the time.
 * The signature covers the event id, the role and the expiry, so none of
 * them can be changed. Server-only.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import type { Interval } from "./availability";
import { getBookingSecret, getSiteUrl } from "./bookingEnv";
import { addDays, warsawDate, warsawInstant } from "./warsawTime";

export type LinkRole = "studio" | "klient";

/** What a valid link grants; `exp` in epoch ms, whole seconds. */
export type LinkClaims = { id: string; role: LinkRole; exp: number };

export const MANAGE_PATH = "/rezerwacja/zarzadzaj";

const ROLES: readonly string[] = ["studio", "klient"];

function sign({ id, role, exp }: LinkClaims, secret: string) {
  return createHmac("sha256", secret)
    .update(`${role}.${id}.${Math.floor(exp / 1000)}`)
    .digest("hex");
}

/** The link's query string: id, r (role), exp (unix seconds), sig. */
export function linkParams(claims: LinkClaims, secret: string) {
  return new URLSearchParams({
    id: claims.id,
    r: claims.role,
    exp: String(Math.floor(claims.exp / 1000)),
    sig: sign(claims, secret),
  }).toString();
}

export function manageUrl(siteUrl: string, claims: LinkClaims, secret: string) {
  return `${siteUrl}${MANAGE_PATH}?${linkParams(claims, secret)}`;
}

type Query = Record<string, string | string[] | undefined>;

/**
 * The link's claims if it is ours, unchanged and not expired; else null.
 * Takes the query as Next.js gives it to pages, or as a plain object.
 */
export function verifyLink(
  query: Query,
  secret: string,
  now: number,
): LinkClaims | null {
  const { id, r, exp, sig } = query;
  if (
    typeof id !== "string" ||
    typeof r !== "string" ||
    typeof exp !== "string" ||
    typeof sig !== "string" ||
    !id ||
    !ROLES.includes(r) ||
    !/^\d{1,12}$/.test(exp) ||
    !/^[0-9a-f]{64}$/.test(sig)
  ) {
    return null;
  }

  const claims: LinkClaims = {
    id,
    role: r as LinkRole,
    exp: Number(exp) * 1000,
  };
  const expected = Buffer.from(sign(claims, secret), "hex");
  if (!timingSafeEqual(expected, Buffer.from(sig, "hex"))) return null;
  return now < claims.exp ? claims : null;
}

export type ManageLinks = Record<LinkRole, string>;

/**
 * When a booking's links expire: at the end of its day (midnight, Warsaw
 * time). A move through the site sends new links counted from the new day;
 * older links keep their own expiry.
 */
export function linkExpiry({ start }: Interval) {
  return warsawInstant(addDays(warsawDate(start), 1), 0);
}

/**
 * Both links to manage a booking (see `linkExpiry`); null when the
 * secret or the site's address isn't configured, so emails go out without
 * them rather than not at all.
 */
export function manageLinks(
  id: string,
  range: Interval,
  env: Record<string, string | undefined> = process.env,
): ManageLinks | null {
  try {
    const secret = getBookingSecret(env);
    const site = getSiteUrl(env);
    const link = (role: LinkRole) =>
      manageUrl(site, { id, role, exp: linkExpiry(range) }, secret);
    return { studio: link("studio"), klient: link("klient") };
  } catch (e) {
    console.error(
      "Brak linków do zarządzania rezerwacją:",
      (e as Error).message,
    );
    return null;
  }
}
