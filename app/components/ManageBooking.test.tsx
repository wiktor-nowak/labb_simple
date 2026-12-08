import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ManageView } from "../lib/manageView";
import ManageBooking from "./ManageBooking";

type OkView = Extract<ManageView, { kind: "ok" }>;

const QUERY = "id=evt1&r=studio&exp=1800000000&sig=abc";

const STUDIO: OkView = {
  kind: "ok",
  role: "studio",
  status: "pending",
  name: "Anna",
  term: "pt 15.01, 16:45–18:45 (2 h)",
  range: { start: 0, end: 1 },
  details: [
    {
      label: "E-mail",
      value: "anna@example.com",
      href: "mailto:anna@example.com",
    },
    { label: "Czego potrzebuje", value: "Wynajem studia" },
  ],
  actions: ["approve", "reject"],
  deadline: "śr 13.01",
  query: QUERY,
};

const CLIENT: OkView = {
  ...STUDIO,
  role: "klient",
  details: [{ label: "Co dostarczamy", value: "Wynajem studia" }],
  actions: ["cancel", "reschedule"],
  query: QUERY.replace("studio", "klient"),
};

let fetchMock: ReturnType<typeof vi.fn>;

function respond(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

beforeEach(() => {
  fetchMock = vi.fn(() => respond({ message: "Rezerwacja zatwierdzona." }));
  vi.stubGlobal("fetch", fetchMock);
});

describe("ManageBooking: studio", () => {
  it("pokazuje termin, status i dane klienta z linkami", () => {
    render(<ManageBooking view={STUDIO} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Anna");
    expect(screen.getByText("pt 15.01, 16:45–18:45 (2 h)")).toBeInTheDocument();
    expect(screen.getByText("Oczekuje na zatwierdzenie")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "anna@example.com" }),
    ).toHaveAttribute("href", "mailto:anna@example.com");
  });

  it("zatwierdza jednym kliknięciem i pokazuje wynik bez przycisków", async () => {
    const user = userEvent.setup();
    render(<ManageBooking view={STUDIO} />);

    await user.click(screen.getByRole("button", { name: "Zatwierdź" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/rezerwacja/zarzadzaj",
      expect.objectContaining({ method: "POST" }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toEqual({
      id: "evt1",
      r: "studio",
      exp: "1800000000",
      sig: "abc",
      action: "approve",
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Rezerwacja zatwierdzona.",
    );
    expect(
      screen.queryByRole("button", { name: "Zatwierdź" }),
    ).not.toBeInTheDocument();
  });

  it("odrzucenie wymaga potwierdzenia", async () => {
    const user = userEvent.setup();
    render(<ManageBooking view={STUDIO} />);

    await user.click(screen.getByRole("button", { name: "Odrzuć" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Tej zmiany nie da się cofnąć/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Nie, wróć" }));
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Odrzuć" }));
    await user.click(screen.getByRole("button", { name: "Tak, odrzuć" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).action).toBe("reject");
  });

  it("dla zatwierdzonej daje odwołanie", () => {
    render(
      <ManageBooking
        view={{ ...STUDIO, status: "confirmed", actions: ["cancel"] }}
      />,
    );
    expect(screen.getByText("Zatwierdzona")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Odwołaj rezerwację" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Zatwierdź" }),
    ).not.toBeInTheDocument();
  });

  it("pokazuje błąd z serwera i zostawia przyciski", async () => {
    fetchMock.mockImplementation(() =>
      respond({ error: "Rezerwacja jest już zatwierdzona." }, 409),
    );
    const user = userEvent.setup();
    render(<ManageBooking view={STUDIO} />);

    await user.click(screen.getByRole("button", { name: "Zatwierdź" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Rezerwacja jest już zatwierdzona.",
    );
  });
});

describe("ManageBooking: klient", () => {
  it("prowadzi do kalendarza, żeby zmienić termin, i podaje limit", () => {
    render(<ManageBooking view={CLIENT} />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Twoja rezerwacja",
    );
    expect(screen.getByRole("link", { name: "Zmień termin" })).toHaveAttribute(
      "href",
      `/kalendarz?${CLIENT.query}`,
    );
    expect(screen.getByText(/do śr 13\.01/)).toBeInTheDocument();
    expect(screen.queryByText("anna@example.com")).not.toBeInTheDocument();
  });

  it("odwołuje po potwierdzeniu", async () => {
    const user = userEvent.setup();
    render(<ManageBooking view={CLIENT} />);

    await user.click(
      screen.getByRole("button", { name: "Odwołaj rezerwację" }),
    );
    await user.click(screen.getByRole("button", { name: "Tak, odwołaj" }));

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      r: "klient",
      action: "cancel",
    });
  });

  it("po terminie zmian nie ma przycisków, jest telefon", () => {
    render(<ManageBooking view={{ ...CLIENT, actions: [] }} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Zmień termin" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "+48 535 520 745" }),
    ).toHaveAttribute("href", "tel:+48535520745");
  });
});
