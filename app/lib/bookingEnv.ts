/*
 * Server-only configuration of the booking calendar. Read on first use rather
 * than at import, so pages that don't book anything build and run without it.
 * Messages name the variables but never echo their values.
 */

type Env = Record<string, string | undefined>;

const SETUP_DOC = "docs/google-calendar-setup.md";

export type GoogleCalendarEnv = {
  serviceAccountEmail: string;
  privateKey: string;
  calendarId: string;
};

function read(env: Env, name: string) {
  return env[name]?.trim() ?? "";
}

export function getGoogleCalendarEnv(
  env: Env = process.env,
): GoogleCalendarEnv {
  const names = [
    "GOOGLE_SERVICE_ACCOUNT_EMAIL",
    "GOOGLE_PRIVATE_KEY",
    "GOOGLE_CALENDAR_ID",
  ] as const;
  const missing = names.filter((name) => !read(env, name));
  if (missing.length > 0) {
    throw new Error(
      `Brak konfiguracji Google Calendar: ${missing.join(", ")} (zob. ${SETUP_DOC})`,
    );
  }

  // .env files keep the key on one line, with its newlines written as "\n";
  // a key pasted on Windows may also carry "\r".
  const privateKey = read(env, "GOOGLE_PRIVATE_KEY")
    .replace(/\\n/g, "\n")
    .replace(/\r/g, "")
    .trim();
  const isPem =
    privateKey.startsWith("-----BEGIN PRIVATE KEY-----") &&
    privateKey.endsWith("-----END PRIVATE KEY-----");
  if (!isPem) {
    throw new Error(
      `GOOGLE_PRIVATE_KEY nie wygląda na klucz prywatny (pole "private_key" z pliku JSON konta serwisowego; zob. ${SETUP_DOC})`,
    );
  }

  return {
    serviceAccountEmail: read(env, "GOOGLE_SERVICE_ACCOUNT_EMAIL"),
    privateKey: `${privateKey}\n`,
    calendarId: read(env, "GOOGLE_CALENDAR_ID"),
  };
}

const MIN_SECRET_LENGTH = 32;

/** Key that signs the approve/reject links sent to the studio. */
export function getBookingSecret(env: Env = process.env): string {
  const secret = read(env, "BOOKING_SECRET");
  if (!secret) {
    throw new Error("Brak konfiguracji rezerwacji: BOOKING_SECRET");
  }
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `BOOKING_SECRET musi mieć co najmniej ${MIN_SECRET_LENGTH} znaki (np. openssl rand -hex 32)`,
    );
  }
  return secret;
}

/** Public address of the site, used to build absolute links in emails. */
export function getSiteUrl(env: Env = process.env): string {
  const value = read(env, "SITE_URL");
  if (!value) {
    throw new Error("Brak konfiguracji rezerwacji: SITE_URL");
  }

  const invalid = new Error(
    "SITE_URL musi być adresem strony, np. https://labbstudio.pl",
  );
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw invalid;
  }
  const isHttp = url.protocol === "https:" || url.protocol === "http:";
  const hasExtras =
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password;
  if (!isHttp || hasExtras) {
    throw invalid;
  }
  return url.origin;
}
