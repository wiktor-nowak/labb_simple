import { render, screen } from "@testing-library/react";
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
});
