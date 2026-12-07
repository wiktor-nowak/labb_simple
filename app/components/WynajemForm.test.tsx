import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WynajemForm from "./WynajemForm";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Imię"), "Anna");
  await user.type(screen.getByLabelText("E-mail"), "anna@example.com");
  await user.type(screen.getByLabelText("Telefon"), "535 520 745");
}

describe("WynajemForm", () => {
  it("czyści wpisywany telefon z niedozwolonych znaków", async () => {
    const user = userEvent.setup();
    render(<WynajemForm />);

    const phone = screen.getByLabelText("Telefon");
    await user.type(phone, "53a5-520");

    expect(phone).toHaveValue("535520");
  });

  it("oznacza niepełny numer jako niepoprawny, a poprawny jako poprawny", async () => {
    const user = userEvent.setup();
    render(<WynajemForm />);

    const phone = screen.getByLabelText<HTMLInputElement>("Telefon");
    await user.type(phone, "535");
    expect(phone.validationMessage).toBe(
      "Podaj 9-cyfrowy numer lub numer z kierunkowym kraju zaczynający się od +.",
    );

    await user.type(phone, "520745");
    expect(phone).toBeValid();
  });

  it("wysyła wypełniony formularz do /api/wynajem i po sukcesie go czyści", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    const user = userEvent.setup();
    render(<WynajemForm />);

    await fillRequired(user);
    await user.click(screen.getByLabelText("Zezwalam na kontakt telefoniczny"));
    await user.click(screen.getByLabelText("Przeszkolony oświetleniowiec"));
    await user.type(screen.getByLabelText("Wiadomość"), "Sesja produktowa");
    await user.click(screen.getByRole("button", { name: "Wyślij zapytanie" }));

    expect(
      await screen.findByText(/Zapytanie zostało wysłane/),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/wynajem");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      imie: "Anna",
      email: "anna@example.com",
      telefon: "535 520 745",
      zgodaTelefon: false,
      potrzeba: "Wynajem studia",
      dostarczamy: ["gafer"],
      termin: "",
      wiadomosc: "Sesja produktowa",
    });
    expect(screen.getByLabelText("Imię")).toHaveValue("");
  });

  it("odznacza ponownie kliknięte dodatkowe potrzeby", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    const user = userEvent.setup();
    render(<WynajemForm />);

    await fillRequired(user);
    const gafer = screen.getByLabelText("Przeszkolony oświetleniowiec");
    await user.click(gafer);
    await user.click(gafer);
    await user.click(screen.getByRole("button", { name: "Wyślij zapytanie" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(
      JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).dostarczamy,
    ).toEqual([]);
  });

  it("blokuje przycisk w trakcie wysyłki", async () => {
    let resolve!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((r) => (resolve = r)));
    const user = userEvent.setup();
    render(<WynajemForm />);

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Wyślij zapytanie" }));

    expect(screen.getByRole("button", { name: "Wysyłanie…" })).toBeDisabled();
    resolve(new Response("{}", { status: 200 }));
    expect(
      await screen.findByRole("button", { name: "Wyślij zapytanie" }),
    ).toBeEnabled();
  });

  it("po błędzie serwera pokazuje komunikat i zachowuje wpisane dane", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    const user = userEvent.setup();
    render(<WynajemForm />);

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Wyślij zapytanie" }));

    expect(await screen.findByText(/Coś poszło nie tak/)).toBeInTheDocument();
    expect(screen.getByLabelText("Imię")).toHaveValue("Anna");
  });

  it("nie wysyła formularza bez wymaganych pól", async () => {
    const user = userEvent.setup();
    render(<WynajemForm />);

    await user.click(screen.getByRole("button", { name: "Wyślij zapytanie" }));

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
