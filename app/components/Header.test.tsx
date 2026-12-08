import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import Header from "./Header";

function mobileMenuToggle() {
  return screen.getByRole("button", { name: "Przełącz menu" });
}

describe("Header", () => {
  it("przycisk Zarezerwuj prowadzi do kalendarza rezerwacji", () => {
    render(<Header />);
    expect(screen.getByRole("link", { name: "Zarezerwuj" })).toHaveAttribute(
      "href",
      "/kalendarz",
    );
  });

  it("menu mobilne jest domyślnie zamknięte i otwiera się przyciskiem", async () => {
    const user = userEvent.setup();
    render(<Header />);

    expect(mobileMenuToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getAllByRole("link", { name: "Studio" })).toHaveLength(1);

    await user.click(mobileMenuToggle());

    expect(mobileMenuToggle()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("link", { name: "Studio" })).toHaveLength(2);
  });

  it("wybór linku w menu mobilnym zamyka menu", async () => {
    const user = userEvent.setup();
    render(<Header />);

    await user.click(mobileMenuToggle());
    await user.click(screen.getAllByRole("link", { name: "Kontakt" })[1]);

    expect(mobileMenuToggle()).toHaveAttribute("aria-expanded", "false");
  });

  it("Cennik otwiera okno z cennikiem zamiast przechodzić na podstronę", async () => {
    const user = userEvent.setup();
    render(<Header />);

    expect(screen.queryByRole("link", { name: "Cennik" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cennik" }));

    const dialog = screen.getByRole("dialog", {
      name: "Cennik wynajmu studia",
    });
    await user.click(within(dialog).getByRole("button", { name: "Zamknij" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Cennik w menu mobilnym zamyka menu i otwiera okno z cennikiem", async () => {
    const user = userEvent.setup();
    render(<Header />);

    await user.click(mobileMenuToggle());
    await user.click(screen.getAllByRole("button", { name: "Cennik" })[1]);

    expect(mobileMenuToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
