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
    render(<BookingPanel open={false} range={RANGE} onClose={() => {}} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("otwarty pokazuje wybrany termin", () => {
    render(<BookingPanel open range={RANGE} onClose={() => {}} />);

    const dialog = screen.getByRole("dialog", { name: "Rezerwacja terminu" });
    expect(dialog).toHaveTextContent("pt 15.01, 14:00–17:00 (3 h)");
  });

  it("blokuje przewijanie strony i przywraca je po zamknięciu", () => {
    document.body.style.overflow = "auto";
    const { rerender } = render(
      <BookingPanel open range={RANGE} onClose={() => {}} />,
    );
    expect(document.body.style.overflow).toBe("hidden");

    rerender(<BookingPanel open={false} range={RANGE} onClose={() => {}} />);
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
    render(<BookingPanel open range={RANGE} onClose={onClose} />);

    await close(user);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("kliknięcie wewnątrz panelu go nie zamyka", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BookingPanel open range={RANGE} onClose={onClose} />);

    await user.click(screen.getByRole("dialog"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("przenosi fokus do panelu po otwarciu", () => {
    render(<BookingPanel open range={RANGE} onClose={() => {}} />);
    expect(screen.getByRole("button", { name: "Zamknij" })).toHaveFocus();
  });
});
