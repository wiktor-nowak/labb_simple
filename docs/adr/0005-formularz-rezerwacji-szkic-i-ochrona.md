# 0005. Formularz rezerwacji: szkic w przeglądarce, pułapka i limit w pamięci

- **Data:** 2026-12-08
- **Status:** Przyjęty

## Kontekst
Etap B ([backlog](../backlog/kalendarz-rezerwacji.md)) dodaje formularz rezerwacji w panelu wysuwanym z kalendarza (`BookingPanel`, `RezerwacjaForm`) i `POST /api/rezerwacja`, który tworzy oczekujące wydarzenie w Google Calendar ([ADR 0003](0003-kalendarz-google-zrodlem-prawdy.md)). Użytkownik chciał, żeby „Zmień termin” zamykał panel bez utraty wpisanych danych, które mają przetrwać do wysłania albo ok. 2 dni (zaproponował cookies). Każde zgłoszenie tworzy wydarzenie w kalendarzu, więc formularz trzeba chronić przed spamem.

## Decyzja
- **Szkic formularza w `localStorage` na 2 dni** (`app/lib/bookingDraft.ts`). Każda zmiana przedłuża ważność, a wysłanie usuwa szkic. Zgoda na regulamin nie jest zapisywana i trzeba ją zaznaczyć przy każdym wysłaniu.
- **Wybrany termin też w `localStorage`** (osobny klucz, ta sama ważność 2 dni). Kalendarz przywraca go po powrocie na stronę i ponownym otwarciu przeglądarki, razem z tygodniem, w którym leży. Odczyt jest w efekcie po hydratacji, bo serwer nie widzi pamięci przeglądarki. Termin spoza dni do rezerwacji jest pomijany, a zajęty pokazuje się jako błędne zaznaczenie. Wysłanie rezerwacji go usuwa. Zmiana tygodnia nie kasuje już zaznaczenia.
- **Maile w dwóch wersjach:** HTML z formatek w `app/emails/` (tabele i style inline, bo klienty pocztowe nie obsługują arkuszy stylów, fontów z sieci ani SVG; logo to plik PNG z `public/images`, wczytywany z adresu strony, a ikony w stopce to emotikony, bo obrazki ikon nie wyświetlały się w poczcie) oraz tekst jako zapas. Dane od klienta są escapowane, a link do wydarzenia trafia do maila tylko z `https://`.
- **Pułapka na boty (honeypot):** ukryte pole `website`. Wypełnione daje udawany sukces bez wydarzenia i maili.
- **Limit 5 zgłoszeń na godzinę z jednego IP** w pamięci procesu (`app/lib/rateLimit.ts`), IP z `X-Forwarded-For`.
- **Ponowne sprawdzenie terminu tuż przed zapisem**, na danych z Google z pominięciem cache (`fetchBusyTime`). Kolizja zwraca 409.
- **Kolejność skutków:** najpierw wydarzenie, potem maile. Bez wydarzenia nie ma maili. Nieudany mail nie cofa rezerwacji: klient dostaje sukces z informacją, a błąd trafia do logów.
- **Maile wysyłamy z `GMAIL_USER`** (ta sama skrzynka co `/wynajem`). Do etapu C zatwierdzanie jest ręczne w Kalendarzu Google (zmiana tytułu i koloru wydarzenia albo jego usunięcie). Mail do studia nie ma już instrukcji, tylko przycisk do wydarzenia.

## Rozważane alternatywy
- **Cookies (propozycja użytkownika):** przeglądarka dołącza je do każdego zapytania, więc imię, telefon i wiadomość krążyłyby do serwera przy każdym kliknięciu. Do tego limit ok. 4 KB na cookie, a wiadomość może mieć do 3000 znaków. `localStorage` daje to samo zachowanie bez tych wad.
- **CAPTCHA (np. Cloudflare Turnstile):** zewnętrzna usługa i dodatkowy krok dla klienta. Odłożone, na wypadek gdyby pułapka i limit nie wystarczyły.
- **Limit w bazie lub Redisie:** projekt nie ma bazy, działa jako jeden proces PM2.

## Konsekwencje
- Szkic jest przypisany do przeglądarki i urządzenia. Na innym urządzeniu formularz jest pusty.
- Limit zeruje się przy restarcie aplikacji i nie jest współdzielony między procesami (jak cache w [ADR 0004](0004-czas-i-cache-dostepnosci.md)). Jeśli aplikacja nie stoi za proxy, `X-Forwarded-For` da się podrobić. Na VPS za nginx to wystarcza.
- Dane klienta trafiają do opisu wydarzenia w Kalendarzu Google. Dlatego formularz wymaga akceptacji regulaminu i polityki prywatności, a polityka powinna wymieniać Google jako miejsce przetwarzania danych.
- Sprawdzenie terminu i zapis wydarzenia nie są atomowe: dwa zgłoszenia na ten sam termin wysłane w tej samej chwili mogą przejść oba. Okno to ułamek sekundy, a studio i tak zatwierdza każdą rezerwację ręcznie (zob. też [ADR 0003](0003-kalendarz-google-zrodlem-prawdy.md)).
- Jeśli Google zapisze wydarzenie, ale jego odpowiedź się nie wczyta, klient zobaczy błąd, choć rezerwacja jest w kalendarzu. To bardzo rzadkie, a studio i tak zobaczy wydarzenie.
