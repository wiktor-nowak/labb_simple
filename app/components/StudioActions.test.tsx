import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import StudioActions from "./StudioActions";

describe("StudioActions", () => {
  it("przycisk Zarezerwuj prowadzi do kalendarza rezerwacji", () => {
    render(<StudioActions />);
    expect(screen.getByRole("link", { name: "Zarezerwuj" })).toHaveAttribute(
      "href",
      "/kalendarz",
    );
  });
});
