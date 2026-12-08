import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { warsawInstant } from "../lib/warsawTime";
import BookingPanel from "./BookingPanel";

const RANGE = {
  start: warsawInstant("2027-01-15", 14 * 60),
  end: warsawInstant("2027-01-15", 17 * 60),
};

describe("BookingPanel", () => {
  it("zamknięty niczego nie renderuje", () => {
    render(
      <BookingPanel
        open={false}
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("otwarty pokazuje wybrany termin", () => {
    render(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "Rezerwacja terminu" });
    expect(dialog).toHaveTextContent("pt 15.01, 14:00–17:00 (3 h)");
  });

  it("zawiera formularz rezerwacji, a „Zmień termin” zamyka panel", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <BookingPanel open range={RANGE} onClose={onClose} onBooked={() => {}} />,
    );

    expect(screen.getByLabelText("Imię")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Zmień termin" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("blokuje przewijanie strony i przywraca je po zamknięciu", () => {
    document.body.style.overflow = "auto";
    const { rerender } = render(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    expect(document.body.style.overflow).toBe("hidden");

    rerender(
      <BookingPanel
        open={false}
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    expect(document.body.style.overflow).toBe("auto");
  });

  it.each([
    [
      "przyciskiem Zamknij",
      (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole("button", { name: "Zamknij" })),
    ],
    [
      "klawiszem Escape",
      (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}"),
    ],
    [
      "kliknięciem w tło",
      (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByTestId("booking-panel-backdrop")),
    ],
  ])("zamyka się %s", async (_, close) => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <BookingPanel open range={RANGE} onClose={onClose} onBooked={() => {}} />,
    );

    await close(user);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("kliknięcie wewnątrz panelu go nie zamyka", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <BookingPanel open range={RANGE} onClose={onClose} onBooked={() => {}} />,
    );

    await user.click(screen.getByRole("dialog"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("nie zabiera fokusu z pola formularza przy przerysowaniu z nowym onClose", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    await user.click(screen.getByLabelText("Imię"));

    rerender(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );

    expect(screen.getByLabelText("Imię")).toHaveFocus();
  });

  it("zatrzymuje fokus w panelu: Tab z ostatniego elementu wraca na pierwszy", async () => {
    const user = userEvent.setup();
    render(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    const close = screen.getByRole("button", { name: "Zamknij" });
    const submit = screen.getByRole("button", { name: "Wyślij rezerwację" });

    submit.focus();
    await user.tab();
    expect(close).toHaveFocus();

    await user.tab({ shift: true });
    expect(submit).toHaveFocus();
  });

  it("przenosi fokus do panelu po otwarciu", () => {
    render(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "Zamknij" })).toHaveFocus();
  });

  it("przy zmianie terminu pokazuje potwierdzenie zmiany zamiast formularza", () => {
    render(
      <BookingPanel
        open
        range={RANGE}
        reschedule={{
          query: "id=evt1&r=klient&exp=1&sig=abc",
          term: "śr 13.01, 10:00–12:00 (2 h)",
          date: "2027-01-13",
          role: "klient",
        }}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );

    expect(
      screen.getByRole("dialog", { name: "Zmiana terminu" }),
    ).toHaveTextContent("śr 13.01, 10:00–12:00 (2 h)");
    expect(
      screen.getByRole("button", { name: "Potwierdź zmianę terminu" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Imię")).not.toBeInTheDocument();
  });

  it("kółko myszy nad tłem przewija panel (kursor po otwarciu bywa poza nim)", () => {
    const scrollBy = vi.fn();
    render(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    screen.getByTestId("booking-panel-scroll").scrollBy = scrollBy;

    fireEvent.wheel(screen.getByTestId("booking-panel-backdrop"), {
      deltaY: 120,
    });

    expect(scrollBy).toHaveBeenCalledWith({ top: 120 });
  });

  it("kółko nad samym panelem przewija go zwyczajnie, bez podwajania", () => {
    const scrollBy = vi.fn();
    render(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    screen.getByTestId("booking-panel-scroll").scrollBy = scrollBy;

    fireEvent.wheel(screen.getByLabelText("Imię"), { deltaY: 120 });

    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("przewija się wnętrze panelu, a nie animowany kontener (Chrome gubi przewijanie elementu w trakcie animacji transform)", () => {
    render(
      <BookingPanel
        open
        range={RANGE}
        onClose={() => {}}
        onBooked={() => {}}
      />,
    );
    const dialog = screen.getByRole("dialog");
    const scroller = screen.getByTestId("booking-panel-scroll");

    expect(dialog).not.toBe(scroller);
    expect(dialog).toContainElement(scroller);
    expect(scroller.className).toContain("overflow-y-auto");
    expect(scroller.className).not.toMatch(/animate-/);
    expect(dialog.className).not.toContain("overflow-y-auto");
  });
});
