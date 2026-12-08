import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { warsawInstant } from "../lib/warsawTime";
import RezerwacjaForm from "./RezerwacjaForm";

const RANGE = {
  start: warsawInstant("2027-01-15", 16 * 60 + 45),
  end: warsawInstant("2027-01-15", 18 * 60 + 45),
};

const fetchMock = vi.fn<typeof fetch>();

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderForm(props: Partial<Parameters<typeof RezerwacjaForm>[0]> = {}) {
  const onBooked = vi.fn();
  const onChangeTerm = vi.fn();
  const user = userEvent.setup();
  const view = render(
    <RezerwacjaForm
      range={RANGE}
      onBooked={onBooked}
      onChangeTerm={onChangeTerm}
      {...props}
    />,
  );
  return { user, onBooked, onChangeTerm, ...view };
}

async function fillAndSend(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Imię"), "Anna");
  await user.type(screen.getByLabelText("E-mail"), "anna@example.com");
  await user.type(screen.getByLabelText("Telefon"), "535 520 745");
  await user.click(screen.getByLabelText("Przeszkolony oświetleniowiec"));
  await user.type(screen.getByLabelText("Wiadomość"), "Sesja");
  await user.click(screen.getByRole("checkbox", { name: /Akceptuję/ }));
  await user.click(screen.getByRole("button", { name: "Wyślij rezerwację" }));
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("RezerwacjaForm", () => {
  it("pokazuje wybrany termin", () => {
    renderForm();
    expect(screen.getByText("pt 15.01, 16:45–18:45 (2 h)")).toBeInTheDocument();
  });

  it("wymaga akceptacji regulaminu i polityki prywatności, z linkami do obu", () => {
    renderForm();

    expect(screen.getByRole("checkbox", { name: /Akceptuję/ })).toBeRequired();
    expect(
      screen.getByRole("link", { name: "regulamin wynajmu" }),
    ).toHaveAttribute("href", "/regulamin-wynajmu");
    expect(
      screen.getByRole("link", { name: "politykę prywatności" }),
    ).toHaveAttribute("href", "/polityka-prywatnosci");
  });

  it("wysyła dane, termin i pustą pułapkę do /api/rezerwacja", async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, emailSent: true }));
    const { user } = renderForm();

    await fillAndSend(user);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/rezerwacja");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      imie: "Anna",
      email: "anna@example.com",
      telefon: "535 520 745",
      zgodaTelefon: true,
      potrzeba: "Wynajem studia",
      dostarczamy: ["gafer"],
      wiadomosc: "Sesja",
      zgodaRegulamin: true,
      website: "",
      start: new Date(RANGE.start).toISOString(),
      end: new Date(RANGE.end).toISOString(),
    });
  });

  it("po sukcesie dziękuje, czyści szkic i zgłasza rezerwację", async () => {
    fetchMock.mockResolvedValue(reply(200, { success: true, emailSent: true }));
    const { user, onBooked } = renderForm();

    await fillAndSend(user);

    expect(
      await screen.findByText(/Dziękujemy! Zgłoszenie zostało przyjęte/),
    ).toBeInTheDocument();
    expect(screen.getByText(/anna@example.com/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Imię")).not.toBeInTheDocument();
    expect(onBooked).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("labb-booking-draft")).toBeNull();
  });

  it("gdy mail nie wyszedł, mówi, że rezerwacja i tak jest zapisana", async () => {
    fetchMock.mockResolvedValue(
      reply(200, { success: true, emailSent: false }),
    );
    const { user } = renderForm();

    await fillAndSend(user);

    expect(
      await screen.findByText(/nie udało się wysłać maila z potwierdzeniem/),
    ).toBeInTheDocument();
  });

  it("gdy termin został zajęty, pokazuje komunikat serwera i zostawia formularz", async () => {
    fetchMock.mockResolvedValue(
      reply(409, { error: "Ten termin właśnie został zajęty. Wybierz inny." }),
    );
    const { user, onBooked } = renderForm();

    await fillAndSend(user);

    expect(
      await screen.findByText(
        "Ten termin właśnie został zajęty. Wybierz inny.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Imię")).toHaveValue("Anna");
    expect(onBooked).not.toHaveBeenCalled();
  });

  it("przy innym błędzie podaje kontakt mailowy", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    const { user } = renderForm();

    await fillAndSend(user);

    expect(await screen.findByText(/labbspace@gmail.com/)).toBeInTheDocument();
  });

  it("„Zmień termin” wywołuje zmianę terminu", async () => {
    const { user, onChangeTerm } = renderForm();

    await user.click(screen.getByRole("button", { name: "Zmień termin" }));

    expect(onChangeTerm).toHaveBeenCalledTimes(1);
  });

  it("zapamiętuje wpisane dane po zamknięciu i ponownym otwarciu, bez zgody", async () => {
    const first = renderForm();
    await first.user.type(screen.getByLabelText("Imię"), "Anna");
    await first.user.click(
      screen.getByLabelText("Przeszkolony oświetleniowiec"),
    );
    await first.user.click(screen.getByRole("checkbox", { name: /Akceptuję/ }));
    first.unmount();

    renderForm();

    expect(screen.getByLabelText("Imię")).toHaveValue("Anna");
    expect(screen.getByLabelText("Przeszkolony oświetleniowiec")).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: /Akceptuję/ }),
    ).not.toBeChecked();
  });

  it("ma ukryte pole-pułapkę niedostępne z klawiatury", () => {
    const { container } = renderForm();

    const trap = container.querySelector<HTMLInputElement>(
      'input[name="website"]',
    );
    expect(trap).not.toBeNull();
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap?.closest("[aria-hidden]")).not.toBeNull();
  });
});
