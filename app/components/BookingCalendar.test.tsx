import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveRange } from "../lib/bookingDraft";
import { warsawInstant } from "../lib/warsawTime";
import BookingCalendar from "./BookingCalendar";

// środa 13.01.2027, 10:00 w Warszawie → rezerwacje od czwartku 14.01
const NOW = Date.parse("2027-01-13T09:00:00Z");

// czw 14.01: wydarzenie 14–17 → zajęte 13–18
const BUSY = {
  busy: [
    { start: "2027-01-14T12:00:00.000Z", end: "2027-01-14T17:00:00.000Z" },
  ],
};

let fetchMock: ReturnType<typeof vi.fn>;

function ok(body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

const cell = (name: string) => screen.getByRole("button", { name });
/** Tile top and height in % of the day's cells, rounded to 0.01. */
const position = (tile: HTMLElement) =>
  ["--tile-top", "--tile-height"].map(
    (name) =>
      Math.round(parseFloat(tile.style.getPropertyValue(name)) * 100) / 100,
  );
const reserveButton = () =>
  screen.getByRole("button", { name: "Zarezerwuj termin" });
const HINT = "Kliknij godzinę zakończenia, żeby wydłużyć wynajem.";
const HINT_EMPTY =
  "Zaznacz wolny czas: przeciągnij po kalendarzu albo wybierz początek i koniec.";

async function renderLoaded(now = NOW) {
  const user = userEvent.setup();
  render(<BookingCalendar now={now} />);
  await screen.findAllByRole("button", { name: /, wolne$/ });
  return user;
}

beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn(() => ok(BUSY));
  vi.stubGlobal("fetch", fetchMock);
});

describe("BookingCalendar", () => {
  it("pobiera zajętość bieżącego tygodnia (pon–nd)", async () => {
    await renderLoaded();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/dostepnosc?od=2027-01-11&do=2027-01-17",
      expect.anything(),
    );
  });

  it("w niedzielę zaczyna od następnego tygodnia, bo dziś nie da się rezerwować", async () => {
    await renderLoaded(Date.parse("2027-01-17T09:00:00Z"));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/dostepnosc?od=2027-01-18&do=2027-01-24",
      expect.anything(),
    );
    expect(
      screen.getByRole("button", { name: "Poprzedni tydzień" }),
    ).toBeDisabled();
  });

  it("oznacza zajęte pola, w tym bufor, bez szczegółów wydarzenia", async () => {
    await renderLoaded();

    expect(cell("czw 14.01, 13:00–13:15, zajęte")).toBeInTheDocument();
    expect(cell("czw 14.01, 17:45–18:00, zajęte")).toBeInTheDocument();
    expect(cell("czw 14.01, 18:00–18:15, wolne")).toBeInTheDocument();
    expect(cell("czw 14.01, 12:45–13:00, wolne")).toBeInTheDocument();
  });

  it("dzisiejszy i miniony czas jest niedostępny, rezerwacje od jutra", async () => {
    await renderLoaded();

    expect(cell("wt 12.01, 15:00–15:15, niedostępne")).toBeInTheDocument();
    expect(cell("śr 13.01, 20:00–20:15, niedostępne")).toBeInTheDocument();
    expect(cell("czw 14.01, 8:00–8:15, wolne")).toBeInTheDocument();
  });

  it("jedno kliknięcie wybiera godzinę od tego momentu", async () => {
    const user = await renderLoaded();
    expect(reserveButton()).toBeDisabled();

    await user.click(cell("pt 15.01, 16:45–17:00, wolne"));

    expect(screen.getByText("pt 15.01, 16:45–17:45 (1 h)")).toBeInTheDocument();
    expect(screen.getByText(HINT)).toBeInTheDocument();
    expect(reserveButton()).toBeEnabled();
  });

  it("drugie kliknięcie wydłuża wynajem do pełnych godzin", async () => {
    const user = await renderLoaded();

    await user.click(cell("pt 15.01, 16:45–17:00, wolne"));
    await user.click(cell("pt 15.01, 18:15–18:30, wolne"));

    expect(screen.getByText("pt 15.01, 16:45–18:45 (2 h)")).toBeInTheDocument();
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(reserveButton()).toBeEnabled();
  });

  it("zaznaczenie można zrobić od końca", async () => {
    const user = await renderLoaded();

    await user.click(cell("pt 15.01, 18:30–18:45, wolne"));
    await user.click(cell("pt 15.01, 17:00–17:15, wolne"));

    expect(screen.getByText("pt 15.01, 16:45–18:45 (2 h)")).toBeInTheDocument();
  });

  it("pola w zaznaczonych pełnych godzinach są oznaczone jako wybrane", async () => {
    const user = await renderLoaded();

    await user.click(cell("pt 15.01, 16:45–17:00, wolne"));

    expect(cell("pt 15.01, 17:30–17:45, wybrane")).toBeInTheDocument();
    expect(cell("pt 15.01, 17:45–18:00, wolne")).toBeInTheDocument();
  });

  it("pokazuje zaznaczenie jako jeden kafelek nad siatką, w kolumnie dnia", async () => {
    const user = await renderLoaded();

    await user.click(cell("pt 15.01, 16:45–17:00, wolne"));
    await user.click(cell("pt 15.01, 18:15–18:30, wolne"));

    const tiles = screen.getAllByTestId("selection-tile");
    expect(tiles).toHaveLength(1);
    const [tile] = tiles;
    expect(tile).toHaveTextContent("Wybrany termin");
    expect(tile).toHaveTextContent("16:45–18:45");
    expect(tile).toHaveTextContent("2 h");
    expect(tile).toHaveClass("items-center", "justify-center", "text-center");
    // 8:45 od otwarcia z 14 h → 62,5 %; 2 h z 14 h → 14,29 %
    expect(position(tile)).toEqual([62.5, 14.29]);
    expect(tile.closest("[data-day]")).toHaveAttribute(
      "data-day",
      "2027-01-15",
    );
  });

  it("kafelek odróżnia zakres niepoprawny i nie przechwytuje kliknięć", async () => {
    const user = await renderLoaded();

    await user.click(cell("czw 14.01, 11:00–11:15, wolne"));
    expect(screen.getByTestId("selection-tile")).toHaveClass(
      "bg-signal",
      "pointer-events-none",
    );

    await user.click(cell("czw 14.01, 18:45–19:00, wolne"));
    const tile = screen.getByTestId("selection-tile");
    expect(tile).toHaveClass("border-dashed");
    expect(tile).not.toHaveClass("bg-signal");
  });

  it("pokazuje zajęty czas jako kafelek nad siatką, bez szczegółów", async () => {
    await renderLoaded();

    const tiles = screen.getAllByTestId("busy-tile");
    expect(tiles).toHaveLength(1);
    const [tile] = tiles;
    expect(tile).toHaveTextContent(/^Zajęte$/i);
    expect(tile.closest("[data-day]")).toHaveAttribute(
      "data-day",
      "2027-01-14",
    );
    expect(tile).toHaveClass("items-center", "justify-center", "bg-[#3d3d3b]");
    // 13:00–18:00: 5 h od otwarcia i 5 h długości z 14 h → 35,71 %
    expect(position(tile)).toEqual([35.71, 35.71]);
  });

  it("przycina kafelek zajętości do godzin otwarcia", async () => {
    fetchMock.mockImplementation(() =>
      ok({
        busy: [
          // pt 15.01, 6:00–9:00 (np. wczesne wydarzenie z buforem)
          {
            start: "2027-01-15T05:00:00.000Z",
            end: "2027-01-15T08:00:00.000Z",
          },
        ],
      }),
    );
    await renderLoaded();

    const tile = screen.getByTestId("busy-tile");
    // 8:00–9:00: 1 h z 14 h → 7,14 %
    expect(position(tile)).toEqual([0, 7.14]);
  });

  it("przycina kafelek zajętości do 22:00 (np. wydarzenie całodniowe)", async () => {
    fetchMock.mockImplementation(() =>
      ok({
        busy: [
          // pt 15.01, całodniowe z buforem: 14.01 23:00 – 16.01 1:00
          {
            start: "2027-01-14T22:00:00.000Z",
            end: "2027-01-16T00:00:00.000Z",
          },
        ],
      }),
    );
    await renderLoaded();

    expect(position(screen.getByTestId("busy-tile"))).toEqual([0, 100]);
  });

  it("dni niedostępne mają inne tło całej kolumny, bez kafelków zajętości", async () => {
    fetchMock.mockImplementation(() =>
      ok({
        busy: [
          // śr 13.01 (dziś, niedostępne)
          {
            start: "2027-01-13T12:00:00.000Z",
            end: "2027-01-13T14:00:00.000Z",
          },
        ],
      }),
    );
    const { container } = render(<BookingCalendar now={NOW} />);
    await screen.findAllByRole("button", { name: /, wolne$/ });

    const today = container.querySelector('[data-day="2027-01-13"]');
    const tomorrow = container.querySelector('[data-day="2027-01-14"]');
    expect(today).toHaveAttribute("data-unavailable", "true");
    expect(tomorrow).not.toHaveAttribute("data-unavailable");
    expect(screen.queryByTestId("busy-tile")).not.toBeInTheDocument();
  });

  it("bez zaznaczenia nie ma kafelka", async () => {
    await renderLoaded();
    expect(screen.queryByTestId("selection-tile")).not.toBeInTheDocument();
  });

  it("zaznaczanie przeciąganiem myszą", async () => {
    const user = await renderLoaded();

    await user.pointer([
      { keys: "[MouseLeft>]", target: cell("pt 15.01, 10:00–10:15, wolne") },
      { target: cell("pt 15.01, 11:30–11:45, wolne") },
      { keys: "[/MouseLeft]" },
    ]);

    expect(screen.getByText("pt 15.01, 10:00–12:00 (2 h)")).toBeInTheDocument();
    expect(reserveButton()).toBeEnabled();
  });

  it("kliknięcie zajętego pola niczego nie zaznacza", async () => {
    const user = await renderLoaded();

    await user.click(cell("czw 14.01, 14:00–14:15, zajęte"));

    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(reserveButton()).toBeDisabled();
  });

  it("zakres przechodzący przez zajęty czas pokazuje błąd i blokuje przycisk", async () => {
    const user = await renderLoaded();

    await user.click(cell("czw 14.01, 11:00–11:15, wolne"));
    await user.click(cell("czw 14.01, 18:45–19:00, wolne"));

    expect(
      screen.getByText("Wybrany czas nachodzi na zajęty termin."),
    ).toBeInTheDocument();
    expect(reserveButton()).toBeDisabled();
  });

  it("zaznacza klawiaturą: strzałki i Enter", async () => {
    const user = await renderLoaded();

    cell("pt 15.01, 10:00–10:15, wolne").focus();
    await user.keyboard("{Enter}");
    for (let i = 0; i < 5; i++) await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");

    expect(screen.getByText("pt 15.01, 10:00–12:00 (2 h)")).toBeInTheDocument();
    expect(cell("pt 15.01, 11:15–11:30, wybrane")).toHaveFocus();
  });

  it("po przeciągnięciu myszą klawiatura nadal zaznacza", async () => {
    const user = await renderLoaded();
    await user.pointer([
      { keys: "[MouseLeft>]", target: cell("pt 15.01, 10:00–10:15, wolne") },
      { target: cell("pt 15.01, 11:30–11:45, wolne") },
      { keys: "[/MouseLeft]" },
    ]);

    cell("sob 16.01, 10:00–10:15, wolne").focus();
    await user.keyboard("{Enter}");

    expect(
      screen.getByText("sob 16.01, 10:00–11:00 (1 h)"),
    ).toBeInTheDocument();
  });

  it("przycisk otwiera panel rezerwacji z wybranym terminem", async () => {
    const user = await renderLoaded();
    await user.click(cell("pt 15.01, 10:00–10:15, wolne"));
    await user.click(cell("pt 15.01, 12:45–13:00, wolne"));

    await user.click(reserveButton());

    expect(
      screen.getByRole("dialog", { name: "Rezerwacja terminu" }),
    ).toHaveTextContent("pt 15.01, 10:00–13:00 (3 h)");
  });

  it("panel zawiera formularz, a „Zmień termin” zamyka go bez utraty wpisanych danych", async () => {
    localStorage.clear();
    const user = await renderLoaded();
    await user.click(cell("pt 15.01, 10:00–10:15, wolne"));
    await user.click(reserveButton());
    await user.type(screen.getByLabelText("Imię"), "Anna");

    await user.click(screen.getByRole("button", { name: "Zmień termin" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(cell("pt 15.01, 12:00–12:15, wolne"));
    await user.click(reserveButton());
    expect(screen.getByLabelText("Imię")).toHaveValue("Anna");
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "pt 15.01, 12:00–13:00 (1 h)",
    );
  });

  it("po wysłaniu rezerwacji odświeża zajętość, a zamknięcie panelu czyści zaznaczenie", async () => {
    localStorage.clear();
    fetchMock.mockImplementation((url: string) =>
      url === "/api/rezerwacja"
        ? ok({ success: true, emailSent: true })
        : ok(BUSY),
    );
    const user = await renderLoaded();
    await user.click(cell("pt 15.01, 10:00–10:15, wolne"));
    await user.click(reserveButton());

    await user.type(screen.getByLabelText("Imię"), "Anna");
    await user.type(screen.getByLabelText("E-mail"), "anna@example.com");
    await user.type(screen.getByLabelText("Telefon"), "535520745");
    await user.click(screen.getByRole("checkbox", { name: /Akceptuję/ }));
    await user.click(screen.getByRole("button", { name: "Wyślij rezerwację" }));
    await screen.findByText(/Zgłoszenie zostało przyjęte/);

    const availabilityCalls = () =>
      fetchMock.mock.calls.filter(([url]) =>
        String(url).startsWith("/api/dostepnosc"),
      ).length;
    await waitFor(() => expect(availabilityCalls()).toBe(2));

    await user.click(screen.getByRole("button", { name: "Zamknij" }));
    expect(screen.getByText(HINT_EMPTY)).toBeInTheDocument();
    expect(reserveButton()).toBeDisabled();
  });

  it("pamięta wybrany termin po powrocie na stronę", async () => {
    const user = await renderLoaded();
    await user.click(cell("pt 15.01, 10:00–10:15, wolne"));
    await user.click(cell("pt 15.01, 11:00–11:15, wolne"));
    cleanup();

    await renderLoaded();

    expect(screen.getByText("pt 15.01, 10:00–12:00 (2 h)")).toBeInTheDocument();
    expect(screen.getAllByTestId("selection-tile")).toHaveLength(1);
    expect(reserveButton()).toBeEnabled();
  });

  it("przywraca termin z innego tygodnia razem z tym tygodniem", async () => {
    saveRange(
      {
        start: warsawInstant("2027-01-20", 9 * 60),
        end: warsawInstant("2027-01-20", 11 * 60),
      },
      NOW,
    );

    render(<BookingCalendar now={NOW} />);

    await screen.findByText("śr 20.01, 9:00–11:00 (2 h)");
    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/dostepnosc?od=2027-01-18&do=2027-01-24",
        expect.anything(),
      ),
    );
  });

  it("pomija zapamiętany termin, którego nie da się już zarezerwować", async () => {
    saveRange(
      {
        start: warsawInstant("2027-01-13", 18 * 60),
        end: warsawInstant("2027-01-13", 19 * 60),
      },
      NOW,
    );

    await renderLoaded();

    expect(screen.getByText(HINT_EMPTY)).toBeInTheDocument();
    expect(screen.queryByTestId("selection-tile")).not.toBeInTheDocument();
  });

  it("zmiana tygodnia nie gubi zaznaczenia", async () => {
    const user = await renderLoaded();
    await user.click(cell("pt 15.01, 10:00–10:15, wolne"));

    await user.click(screen.getByRole("button", { name: "Następny tydzień" }));
    await user.click(screen.getByRole("button", { name: "Poprzedni tydzień" }));
    await screen.findAllByRole("button", { name: /, wolne$/ });

    expect(screen.getByText("pt 15.01, 10:00–11:00 (1 h)")).toBeInTheDocument();
  });

  it("po wysłaniu rezerwacji zapomina zapamiętany termin", async () => {
    fetchMock.mockImplementation((url: string) =>
      url === "/api/rezerwacja"
        ? ok({ success: true, emailSent: true })
        : ok(BUSY),
    );
    const user = await renderLoaded();
    await user.click(cell("pt 15.01, 10:00–10:15, wolne"));
    expect(localStorage.getItem("labb-booking-range")).not.toBeNull();
    await user.click(reserveButton());

    await user.type(screen.getByLabelText("Imię"), "Anna");
    await user.type(screen.getByLabelText("E-mail"), "anna@example.com");
    await user.type(screen.getByLabelText("Telefon"), "535520745");
    await user.click(screen.getByRole("checkbox", { name: /Akceptuję/ }));
    await user.click(screen.getByRole("button", { name: "Wyślij rezerwację" }));
    await screen.findByText(/Zgłoszenie zostało przyjęte/);

    expect(localStorage.getItem("labb-booking-range")).toBeNull();
  });

  it("nie pozwala cofnąć się przed bieżący tydzień, a dalej pobiera kolejny", async () => {
    const user = await renderLoaded();

    expect(
      screen.getByRole("button", { name: "Poprzedni tydzień" }),
    ).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Następny tydzień" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/dostepnosc?od=2027-01-18&do=2027-01-24",
        expect.anything(),
      ),
    );
  });

  it("przy błędzie pokazuje komunikat zamiast wolnych terminów i pozwala ponowić", async () => {
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(new Response("{}", { status: 502 })),
    );
    const user = userEvent.setup();
    render(<BookingCalendar now={NOW} />);

    await screen.findByText("Nie udało się pobrać dostępności.");
    expect(
      screen.queryByRole("button", { name: /wolne$/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spróbuj ponownie" }));

    await screen.findByRole("button", { name: "pt 15.01, 10:00–10:15, wolne" });
  });

  describe("zmiana terminu rezerwacji", () => {
    const RESCHEDULE = {
      query: "id=evt1&r=klient&exp=1800000000&sig=abc",
      term: "śr 20.01, 10:00–12:00 (2 h)",
      date: "2027-01-20",
      role: "klient" as const,
    };

    async function renderReschedule() {
      const user = userEvent.setup();
      render(<BookingCalendar now={NOW} reschedule={RESCHEDULE} />);
      await screen.findAllByRole("button", { name: /, wolne$/ });
      return user;
    }

    it("otwiera tydzień rezerwacji i pyta o zajętość z linkiem klienta", async () => {
      await renderReschedule();

      expect(fetchMock).toHaveBeenCalledWith(
        `/api/dostepnosc?od=2027-01-18&do=2027-01-24&${RESCHEDULE.query}`,
        expect.anything(),
      );
      expect(screen.getByText(/Zmieniasz termin rezerwacji/)).toHaveTextContent(
        "śr 20.01, 10:00–12:00 (2 h)",
      );
    });

    it("po wyborze otwiera potwierdzenie zmiany, nie formularz", async () => {
      const user = await renderReschedule();

      await user.click(cell("czw 21.01, 10:00–10:15, wolne"));
      await user.click(reserveButton());

      const dialog = screen.getByRole("dialog", { name: "Zmiana terminu" });
      expect(dialog).toHaveTextContent("czw 21.01, 10:00–11:00 (1 h)");
      expect(screen.queryByLabelText("Imię")).not.toBeInTheDocument();
    });

    it("nie zapisuje ani nie przywraca terminu z pamięci przeglądarki", async () => {
      saveRange(
        {
          start: warsawInstant("2027-01-15", 9 * 60),
          end: warsawInstant("2027-01-15", 10 * 60),
        },
        NOW,
      );
      const before = localStorage.getItem("labb-booking-range");
      const user = await renderReschedule();

      expect(screen.queryByTestId("selection-tile")).not.toBeInTheDocument();
      await user.click(cell("czw 21.01, 10:00–10:15, wolne"));
      expect(localStorage.getItem("labb-booking-range")).toBe(before);
    });
  });
});
