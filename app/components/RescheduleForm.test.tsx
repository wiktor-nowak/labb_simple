import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { warsawInstant } from "../lib/warsawTime";
import RescheduleForm, { type Reschedule } from "./RescheduleForm";

const RESCHEDULE: Reschedule = {
  query: "id=evt1&r=klient&exp=1800000000&sig=abc",
  term: "pt 15.01, 16:45–18:45 (2 h)",
  date: "2027-01-15",
  role: "klient",
};
const RANGE = {
  start: warsawInstant("2027-01-20", 9 * 60),
  end: warsawInstant("2027-01-20", 11 * 60),
};
const NEW_LINK =
  "https://labbstudio.pl/rezerwacja/zarzadzaj?id=evt1&r=klient&exp=1&sig=def";

let fetchMock: ReturnType<typeof vi.fn>;

function respond(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

function renderForm(props: Partial<Parameters<typeof RescheduleForm>[0]> = {}) {
  const onChangeTerm = vi.fn();
  const onBooked = vi.fn();
  render(
    <RescheduleForm
      reschedule={RESCHEDULE}
      range={RANGE}
      onChangeTerm={onChangeTerm}
      onBooked={onBooked}
      {...props}
    />,
  );
  return { onChangeTerm, onBooked };
}

beforeEach(() => {
  fetchMock = vi.fn(() =>
    respond({ message: "Termin zmieniony.", manageUrl: NEW_LINK }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

describe("RescheduleForm", () => {
  it("pokazuje poprzedni i nowy termin", () => {
    renderForm();
    expect(screen.getByText("pt 15.01, 16:45–18:45 (2 h)")).toBeInTheDocument();
    expect(screen.getByText("śr 20.01, 9:00–11:00 (2 h)")).toBeInTheDocument();
  });

  it("dla klienta mówi o ponownym zatwierdzeniu, dla studia o mailu do klienta", () => {
    renderForm();
    expect(
      screen.getByText(/czekał na potwierdzenie studia/),
    ).toBeInTheDocument();
  });

  it("dla studia mówi, że status się nie zmieni, a klient dostanie mail", () => {
    renderForm({ reschedule: { ...RESCHEDULE, role: "studio" } });
    expect(
      screen.getByText(/Status rezerwacji się nie zmieni/),
    ).toHaveTextContent("Klient dostanie e-mail z nowym terminem");
  });

  it("„Zmień termin” wraca do kalendarza", async () => {
    const user = userEvent.setup();
    const { onChangeTerm } = renderForm();

    await user.click(screen.getByRole("button", { name: "Zmień termin" }));

    expect(onChangeTerm).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("potwierdza zmianę z podpisanym linkiem i nowym terminem", async () => {
    const user = userEvent.setup();
    const { onBooked } = renderForm();

    await user.click(
      screen.getByRole("button", { name: "Potwierdź zmianę terminu" }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/rezerwacja/zarzadzaj",
      expect.objectContaining({ method: "POST" }),
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      id: "evt1",
      r: "klient",
      exp: "1800000000",
      sig: "abc",
      action: "reschedule",
      start: new Date(RANGE.start).toISOString(),
      end: new Date(RANGE.end).toISOString(),
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Termin zmieniony.",
    );
    expect(
      screen.getByRole("link", { name: "Przejdź do rezerwacji" }),
    ).toHaveAttribute("href", NEW_LINK);
    expect(onBooked).toHaveBeenCalledTimes(1);
  });

  it("pokazuje błąd z serwera i pozwala spróbować ponownie", async () => {
    fetchMock.mockImplementation(() =>
      respond(
        { error: "Ten termin właśnie został zajęty. Wybierz inny." },
        409,
      ),
    );
    const user = userEvent.setup();
    const { onBooked } = renderForm();

    await user.click(
      screen.getByRole("button", { name: "Potwierdź zmianę terminu" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ten termin właśnie został zajęty. Wybierz inny.",
    );
    expect(onBooked).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Potwierdź zmianę terminu" }),
    ).toBeEnabled();
  });
});
