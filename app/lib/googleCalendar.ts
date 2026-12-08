/*
 * Thin adapter over the Google Calendar REST API for the Booking Calendar
 * (ADR 0003). Server-only.
 */

import type { CalendarEvent } from "./availability";
import { getGoogleCalendarEnv } from "./bookingEnv";
import { getCalendarAuth } from "./googleAuth";

const API = "https://www.googleapis.com/calendar/v3";

/** A failed call to Google; `status` is the HTTP status, 0 if none. */
export class GoogleCalendarError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
    this.name = "GoogleCalendarError";
  }
}

async function authHeader() {
  const { token } = await getCalendarAuth().getAccessToken();
  if (!token) {
    throw new GoogleCalendarError("Brak tokenu dostępu do Google Calendar");
  }
  return { Authorization: `Bearer ${token}` };
}

function eventsUrl(calendarId: string) {
  return new URL(`${API}/calendars/${encodeURIComponent(calendarId)}/events`);
}

/** One event as read for managing a booking. */
export type FullEvent = CalendarEvent & {
  id: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  extendedProperties?: { private?: Record<string, string> };
};

function eventUrl(calendarId: string, id: string) {
  return `${eventsUrl(calendarId)}/${encodeURIComponent(id)}`;
}

/** 404 and 410: the event was deleted, or never was. */
const isGone = (status: number) => status === 404 || status === 410;

type EventsPage = { items?: CalendarEvent[]; nextPageToken?: string };

/**
 * Events of the Booking Calendar that overlap [from, to), with recurring
 * events expanded. Only the fields Busy Time needs are fetched, so titles and
 * descriptions never reach this server's memory, let alone a visitor.
 */
export async function listEvents(
  from: number,
  to: number,
): Promise<CalendarEvent[]> {
  const { calendarId } = getGoogleCalendarEnv();
  const headers = await authHeader();
  const events: CalendarEvent[] = [];
  let pageToken: string | undefined;

  do {
    const url = eventsUrl(calendarId);
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("timeMin", new Date(from).toISOString());
    url.searchParams.set("timeMax", new Date(to).toISOString());
    url.searchParams.set("maxResults", "2500");
    url.searchParams.set(
      "fields",
      "items(id,status,transparency,start,end),nextPageToken",
    );
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const response = await fetch(url.toString(), {
      headers,
      cache: "no-store",
    });
    if (!response.ok) {
      throw new GoogleCalendarError(
        `Google Calendar odpowiedział ${response.status} przy pobieraniu wydarzeń`,
        response.status,
      );
    }
    const page = (await response.json()) as EventsPage;
    events.push(...(page.items ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);

  return events;
}

/** Creates an event in the Booking Calendar; returns its id and web link. */
export async function createEvent(
  event: object,
): Promise<{ id: string; htmlLink?: string }> {
  const { calendarId } = getGoogleCalendarEnv();
  const response = await fetch(eventsUrl(calendarId).toString(), {
    method: "POST",
    headers: { ...(await authHeader()), "Content-Type": "application/json" },
    body: JSON.stringify(event),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new GoogleCalendarError(
      `Google Calendar odpowiedział ${response.status} przy tworzeniu wydarzenia`,
      response.status,
    );
  }
  const { id, htmlLink } = (await response.json()) as {
    id: string;
    htmlLink?: string;
  };
  return { id, htmlLink };
}

/** One event, or null if it is gone or cancelled. */
export async function getEvent(id: string): Promise<FullEvent | null> {
  const { calendarId } = getGoogleCalendarEnv();
  const response = await fetch(eventUrl(calendarId, id), {
    headers: await authHeader(),
    cache: "no-store",
  });
  if (isGone(response.status)) return null;
  if (!response.ok) {
    throw new GoogleCalendarError(
      `Google Calendar odpowiedział ${response.status} przy pobieraniu wydarzenia`,
      response.status,
    );
  }
  const event = (await response.json()) as FullEvent;
  return event.status === "cancelled" ? null : event;
}

/** Changes the given fields of an event; returns its id and web link. */
export async function patchEvent(
  id: string,
  changes: object,
): Promise<{ id: string; htmlLink?: string }> {
  const { calendarId } = getGoogleCalendarEnv();
  const response = await fetch(eventUrl(calendarId, id), {
    method: "PATCH",
    headers: { ...(await authHeader()), "Content-Type": "application/json" },
    body: JSON.stringify(changes),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new GoogleCalendarError(
      `Google Calendar odpowiedział ${response.status} przy zmianie wydarzenia`,
      response.status,
    );
  }
  const event = (await response.json()) as { id: string; htmlLink?: string };
  return { id: event.id, htmlLink: event.htmlLink };
}

/** Deletes an event; one that is already gone counts as deleted. */
export async function deleteEvent(id: string): Promise<void> {
  const { calendarId } = getGoogleCalendarEnv();
  const response = await fetch(eventUrl(calendarId, id), {
    method: "DELETE",
    headers: await authHeader(),
    cache: "no-store",
  });
  if (response.ok || isGone(response.status)) return;
  throw new GoogleCalendarError(
    `Google Calendar odpowiedział ${response.status} przy usuwaniu wydarzenia`,
    response.status,
  );
}
