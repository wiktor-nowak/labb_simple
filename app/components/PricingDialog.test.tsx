import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { INCLUDED_EQUIPMENT_LABELS } from "../lib/equipment";
import PricingDialog from "./PricingDialog";

describe("PricingDialog", () => {
  it("zamknięty niczego nie renderuje", () => {
    render(<PricingDialog open={false} onClose={() => {}} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("otwarty pokazuje cennik i Included Equipment", () => {
    render(<PricingDialog open onClose={() => {}} />);

    const dialog = screen.getByRole("dialog", {
      name: "Cennik wynajmu studia",
    });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("240 zł")).toBeInTheDocument();
    for (const label of INCLUDED_EQUIPMENT_LABELS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("przycisk Zarezerwuj prowadzi do kalendarza rezerwacji", () => {
    render(<PricingDialog open onClose={() => {}} />);
    expect(screen.getByRole("link", { name: "Zarezerwuj" })).toHaveAttribute(
      "href",
      "/kalendarz",
    );
  });

  it("blokuje przewijanie strony i przywraca je po zamknięciu", () => {
    document.body.style.overflow = "auto";
    const { rerender } = render(<PricingDialog open onClose={() => {}} />);
    expect(document.body.style.overflow).toBe("hidden");

    rerender(<PricingDialog open={false} onClose={() => {}} />);
    expect(document.body.style.overflow).toBe("auto");
  });

  it.each([
    [
      "przyciskiem Zamknij",
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole("button", { name: "Zamknij" })),
    ],
    [
      "klawiszem Escape",
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.keyboard("{Escape}"),
    ],
    [
      "kliknięciem w tło",
      async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole("dialog").parentElement!),
    ],
  ])("zamyka się %s", async (_, close) => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<PricingDialog open onClose={onClose} />);

    await close(user);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("kliknięcie w treść okna go nie zamyka", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<PricingDialog open onClose={onClose} />);

    await user.click(screen.getByText("Stawki godzinowe"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("link do sprzętu prowadzi na /sprzet i zamyka okno", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<PricingDialog open onClose={onClose} />);

    const link = screen.getByRole("link", { name: /Sprawdź sprzęt/ });
    expect(link).toHaveAttribute("href", "/sprzet");
    await user.click(link);
    expect(onClose).toHaveBeenCalled();
  });
});
