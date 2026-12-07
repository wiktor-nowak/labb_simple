import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SpecTable from "./SpecTable";

const ROWS = [
  { label: "Moc", value: "500 W" },
  { label: "CRI", value: "98" },
];

describe("SpecTable", () => {
  it("pokazuje każdy parametr z wartością, w podanej kolejności", () => {
    render(<SpecTable rows={ROWS} />);

    const labels = screen
      .getAllByText(/^(Moc|CRI)$/)
      .map((el) => el.textContent);
    expect(labels).toEqual(["Moc", "CRI"]);
    expect(screen.getByText("500 W")).toBeInTheDocument();
    expect(screen.getByText("98")).toBeInTheDocument();
  });

  it("bez krawędzi nie rysuje linii nad pierwszym ani pod ostatnim wierszem", () => {
    const { container } = render(<SpecTable rows={ROWS} showEdges={false} />);

    const table = container.firstElementChild!;
    expect(table).not.toHaveClass("border-t");
    const rows = Array.from(table.children);
    expect(rows[0]).toHaveClass("border-b");
    expect(rows[1]).not.toHaveClass("border-b");
  });

  it("z krawędziami (domyślnie) rysuje linię nad tabelą i pod każdym wierszem", () => {
    const { container } = render(<SpecTable rows={ROWS} />);

    const table = container.firstElementChild!;
    expect(table).toHaveClass("border-t");
    for (const row of Array.from(table.children)) {
      expect(row).toHaveClass("border-b");
    }
  });
});
