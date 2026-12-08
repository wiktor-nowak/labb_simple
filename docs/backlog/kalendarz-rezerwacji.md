# Feature: kalendarz rezerwacji zsynchronizowany z Google Calendar

Status: **zaplanowany, nie rozpoczęty.** Realizacja etapami 0 → A → B → C. Po każdym etapie przerwa na akceptację użytkownika i osobny commit. Każdy etap przechodzi przez `/feature` (TDD + verifier).

## Cel

Klient widzi na stronie, kiedy studio jest zajęte (bez szczegółów), zaznacza wolny termin w widoku tygodnia i wysyła formularz rezerwacji. Rezerwacja trafia do Google Calendar jako **oczekująca**. Administrator zatwierdza ją albo odrzuca przyciskiem w mailu, bez panelu administracyjnego. Kalendarz Google jest **jedynym źródłem prawdy**: to, co w nim jest, blokuje termin, a usunięcie wydarzenia go zwalnia.

## Decyzje (ustalone z użytkownikiem 2026-12-07)

| Temat | Decyzja |
|---|---|
| Oczekująca rezerwacja | **Blokuje termin** na stronie, tak jak zatwierdzona |
| Bufor | **1 h przed i 1 h po** każdym wydarzeniu, także dodanym ręcznie w Google |
| Sąsiednie rezerwacje | **Mogą współdzielić godzinę buforu**: A 14–17 i B 18–20 są OK (17–18 to wspólny bufor) |
| Godziny otwarcia | **8:00–23:00** (rezerwacja musi się zmieścić w tych godzinach; bufor może z nich wychodzić) |
| Krok wyboru | **30 min** |
| Minimalny czas wynajmu | **1 h** |
| Horyzont | **do 3 miesięcy** w przód od dziś |
| Maile do klienta | **Tak**: potwierdzenie przyjęcia zgłoszenia, a potem mail o zatwierdzeniu albo odrzuceniu |
| Odrzucenie | **Usunięcie** wydarzenia z Google |
| Kalendarz | **Osobny, dedykowany** kalendarz na prywatnym koncie Google (nie Workspace) |
| Skrzynka | Jest osobny adres mailowy do systemu. *Do potwierdzenia przy etapie B: czy to obecny `GMAIL_USER`, czy nowe dane SMTP* |
| Panel admina | **Nie** (na razie). Zarządzanie przez podpisane linki w mailu |
| Obecny `/wynajem` | **Bez zmian.** Nowy formularz na nowej podstronie |

### Reguła zajętości (wspólna dla widoku i walidacji)

- Zajęty przedział = każde wydarzenie z kalendarza rozszerzone o ±1 h, a nakładające się lub stykające przedziały są scalane.
- Nowy zakres `[start, end)` jest dopuszczalny, gdy:
  - **nie przecina** żadnego zajętego przedziału (styk krawędzi to nie kolizja);
  - mieści się w 8:00–23:00 jednego dnia;
  - trwa ≥ 1 h, a granice leżą na siatce 30 min;
  - zaczyna się w przyszłości i ≤ 3 miesiące od dziś.
- Te same warunki sprawdza UI (podczas zaznaczania) i serwer (przy wysyłce, bo dane mogły się zmienić).
- Uwzględniamy wydarzenia o statusie `confirmed` i `tentative`. **Pomijamy** `cancelled` i wydarzenia z „Pokaż jako: dostępny” (`transparency: transparent`). To pozwala wpisać w kalendarz notatkę, która niczego nie blokuje.
- Wydarzenie całodniowe blokuje cały dzień.
- Wszystkie obliczenia w strefie **`Europe/Warsaw`**, niezależnie od strefy serwera (VPS = UTC) i przeglądarki.

## Konfiguracja Google (jednorazowo, robi użytkownik; instrukcja krok po kroku do przygotowania w etapie 0)

1. Google Cloud Console: utwórz projekt, włącz **Google Calendar API**.
2. Utwórz **konto serwisowe** (service account), wygeneruj klucz JSON.
3. W Google Calendar (konto studia): ustawienia dedykowanego kalendarza → „Udostępnij określonym osobom” → e-mail konta serwisowego z uprawnieniem **„Wprowadzanie zmian w wydarzeniach”**.
4. Skopiuj **identyfikator kalendarza** (Ustawienia kalendarza → „Integracja kalendarza”).
5. Wpisz zmienne do `.env` lokalnie i na VPS.

Konto serwisowe na prywatnym koncie Google **nie może zapraszać uczestników** (bez domain-wide delegation). Dlatego klient dostaje maile od nas, a nie zaproszenie z Google.

### Nowe zmienne (`.env.example`)

```
GOOGLE_SERVICE_ACCOUNT_EMAIL=   # client_email z klucza JSON
GOOGLE_PRIVATE_KEY=             # private_key z klucza JSON (z \n w jednej linii, w cudzysłowie)
GOOGLE_CALENDAR_ID=             # ID dedykowanego kalendarza
BOOKING_SECRET=                 # losowe ≥ 32 znaki, do podpisywania linków (openssl rand -hex 32)
SITE_URL=                       # np. https://labbstudio.pl, do budowania linków w mailach
```

## Etap 0: przygotowanie

**Status: zrobiony (2026-12-07).**

- [x] Vitest w projekcie (zrobione razem z konfiguracją narzędzi).
- [x] Zależność `google-auth-library`; `app/lib/googleAuth.ts`: `getCalendarAuth()` (jeden klient `JWT` na proces, zakres `calendar.events`).
- [x] Nowe zmienne w `.env.example` i README; `app/lib/bookingEnv.ts`: `getGoogleCalendarEnv()`, `getBookingSecret()`, `getSiteUrl()` z czytelnymi błędami, czytane leniwie.
- [x] Instrukcja konfiguracji Google: [`docs/google-calendar-setup.md`](../google-calendar-setup.md).
- [x] [ADR 0003](../adr/0003-kalendarz-google-zrodlem-prawdy.md) (numer 0002 zajęło wdrożenie narzędzi jakości).
- [x] `GLOSSARY.md`, sekcja *Booking*: Booking Calendar, Booking, Pending Booking, Approved Booking, Buffer, Busy Time. Słownik jest po angielsku, polskie odpowiedniki są w nawiasach.

## Etap A: kalendarz dostępności `/kalendarz`

1. **`app/lib/availability.ts`**: czysta logika, bez I/O:
   - `toBusyIntervals(events, bufferMinutes)`: filtrowanie (statusy, transparency), bufor, wydarzenia całodniowe, scalanie;
   - `validateRange(range, busy, now)`: zwraca listę błędów (kolizja, poza godzinami, < 1 h, poza siatką, przeszłość, > 3 mies.);
   - pomocnicze funkcje strefy `Europe/Warsaw` (np. przez `Intl.DateTimeFormat`, bez ciężkiej biblioteki dat; jeśli okaże się nieczytelne, rozważyć `date-fns-tz` i zapisać to w ADR).
   - **Testy:** 14–17 daje 13–18; scalanie nakładających się i stykających; A 14–17 + B 18–20 jest dopuszczalne (wspólny bufor); B 17:30–19 to kolizja; całodniowe; pominięcie `cancelled` i `transparent`; styk krawędzi to brak kolizji; granice 8:00 i 23:00; 30 min odrzucone, 60 min OK; 10:15 poza siatką; przeszłość; +3 mies. + 1 dzień odrzucone; **dni zmiany czasu** (ostatnia niedziela marca i października).
2. **`app/lib/googleCalendar.ts`**: cienki adapter: `listEvents(from, to)`, `createEvent`, `patchEvent`, `deleteEvent`, `getEvent`. Token z `google-auth-library`. Wydarzenia zawsze z `singleEvents=true` (rozwinięte cykliczne).
   - **Testy** (z zamockowanym `fetch`): poprawne URL/parametry, mapowanie odpowiedzi, obsługa 404/410 przy usuniętym wydarzeniu.
3. **`GET /api/dostepnosc?od=YYYY-MM-DD&do=YYYY-MM-DD`**: zwraca **wyłącznie** `{ busy: [{ start, end }] }` (ISO). Zakres maks. ok. 6 tygodni, w granicach horyzontu. Cache ok. 60 s (`revalidate` / `unstable_cache` z tagiem `availability`).
   - **Testy:** w odpowiedzi nie ma `summary`/`description`/`id`; zły lub zbyt szeroki zakres daje 400; błąd Google daje 502 z ogólnym komunikatem.
4. **Strona `/kalendarz`** + komponent `BookingCalendar` (client):
   - widok tygodnia (pon–nd), wiersze co 30 min od 8:00 do 23:00, nawigacja poprzedni/następny tydzień (w granicach horyzontu), na mobile widok jednego dnia z przełącznikiem;
   - zajęte bloki: `surface` + kreskowanie/halftone, etykieta mono „ZAJĘTE”. **Bez zieleni** (zieleń tylko dla akcji);
   - zaznaczenie: przeciąganie myszą (desktop/tablet); na dotyku **tap początek → tap koniec**. Zaznaczenie w kolorze `signal`, z podsumowaniem „pt 12.12, 14:00–17:00 (3 h)”;
   - niedozwolone zaznaczenie pokazuje komunikat z `validateRange`, a przycisk jest nieaktywny;
   - przycisk `ZAREZERWUJ TERMIN` prowadzi do `/rezerwacja?start=<ISO>&end=<ISO>`;
   - dostępność klawiaturą (strzałki + Enter/Spacja do zaznaczania), `aria-label` na komórkach;
   - nawigacja: link w Header i sitemap. *Do decyzji przy etapie A: czy przycisk `ZAREZERWUJ` w headerze ma od razu kierować do `/kalendarz`.*
   - **Testy:** czysta funkcja `selectionToRange(anchorCell, currentCell)` (odwrotny kierunek, zaokrąglanie do siatki) + test komponentu: kliknięcie zajętej komórki nie zaznacza, poprawne zaznaczenie aktywuje przycisk z właściwym href.

## Etap B: formularz `/rezerwacja` i wydarzenie oczekujące

5. **Strona `/rezerwacja`**: nowy `RezerwacjaForm` (wzorowany na `WynajemForm`, wspólna walidacja z `app/lib/wynajem.ts`):
   - termin z query, pokazany tylko do odczytu, z linkiem „zmień termin” (powrót do `/kalendarz` na tym tygodniu);
   - brak lub niepoprawny termin w URL: komunikat i link do kalendarza;
   - honeypot (ukryte pole) przeciw botom.
6. **`POST /api/rezerwacja`**:
   1. walidacja danych (jak `/api/wynajem`) i `validateRange` na **świeżych** danych z Google (bez cache);
   2. kolizja daje **409** z komunikatem „Termin właśnie został zajęty”;
   3. `createEvent`:
      - tytuł `[OCZEKUJE] {imię}: {potrzeba}`, `status: tentative`, osobny `colorId`;
      - opis ze wszystkimi danymi z formularza;
      - `extendedProperties.private`: `{ labbBooking: "1", labbStatus: "pending", clientEmail, … }`;
      - czas wydarzenia = **czas wynajmu bez buforu** (bufor dolicza aplikacja);
   4. mail do studia: dane jak w `/api/wynajem` + termin + przyciski **ZATWIERDŹ** / **ODRZUĆ** (HTML + wersja tekstowa);
   5. mail do klienta: „Otrzymaliśmy zgłoszenie, czeka na potwierdzenie” + podsumowanie terminu;
   6. `revalidateTag("availability")`;
   7. Jeśli mail się nie wyśle, wydarzenie zostaje, błąd trafia do logów, a klient dostaje sukces z dopiskiem. Jeśli nie powstanie wydarzenie, maili nie wysyłamy, klient dostaje 500.
   - Prosty limit zgłoszeń z jednego IP (w pamięci, np. 5/h): ochrona kalendarza przed spamem.
   - **Testy:** `buildPendingEvent(payload, range)` (tytuł, opis, extendedProperties, czasy w strefie Warszawy); 400 przy złych danych lub zakresie; 409 przy kolizji; honeypot wypełniony daje udawany sukces bez wydarzenia; kolejność efektów (bez wydarzenia nie ma maili).

## Etap C: zatwierdzanie i odrzucanie z maila

7. **Linki w mailu:** `/rezerwacja/akcja?id={eventId}&a={approve|reject}&exp={unix}&sig={hmac}`
   - `sig = HMAC-SHA256(BOOKING_SECRET, "{id}.{a}.{exp}")`, porównanie przez `timingSafeEqual`;
   - `exp` = koniec rezerwacji (po nim link wygasa).
8. **Strona `/rezerwacja/akcja`**:
   - GET weryfikuje podpis, pobiera wydarzenie i pokazuje szczegóły oraz przycisk „Zatwierdź” / „Odrzuć”. **GET niczego nie zmienia**, bo skanery linków w poczcie otwierają linki automatycznie;
   - przycisk wysyła POST (server action albo `/api/rezerwacja/akcja`), który ponownie weryfikuje podpis.
9. **Zatwierdzenie:**
   - `patchEvent`: `status: confirmed`, tytuł `Wynajem: {imię}`, `labbStatus: confirmed`, kolor zatwierdzonych;
   - opis z planem czasowym: przygotowanie (start − 1 h), wynajem, sprzątanie (koniec + 1 h), plus wszystkie dane klienta i zamówione usługi;
   - mail do klienta z potwierdzeniem, adresem studia i linkiem do `/jak-dotrzec`.
10. **Odrzucenie:** `deleteEvent` + mail do klienta z informacją o odrzuceniu i zaproszeniem do wyboru innego terminu.
11. **Idempotencja i błędy:**
    - już zatwierdzone: „Rezerwacja jest już zatwierdzona”;
    - wydarzenie usunięte (404/410): „Rezerwacja nie istnieje (usunięta lub odrzucona)”;
    - zły lub wygasły podpis: 403 bez szczegółów.
    - **Testy:** `signAction`/`verifyAction` (poprawny, zmieniony id/akcja/exp, wygasły); approve na pending zmienia status i wysyła maila; approve na confirmed nic nie robi; reject na nieistniejącym daje komunikat bez wyjątku; GET nie wywołuje `patchEvent`/`deleteEvent`.

## Ryzyka do pilnowania

1. **Skanery linków w poczcie**: dlatego GET niczego nie zmienia (pkt 8).
2. **Strefy czasowe i zmiana czasu**: wszystko w `Europe/Warsaw`, testy dni zmiany czasu.
3. **Wyścig dwóch zgłoszeń na ten sam termin**: ponowne sprawdzenie przy POST zmniejsza ryzyko, ale go nie eliminuje. Na tę skalę to akceptowalne, a admin i tak zatwierdza ręcznie.
4. **Spam tworzący wydarzenia**: honeypot + limit z IP. W razie potrzeby później Cloudflare Turnstile.
5. **Limity Google API**: cache 60 s na odczyt dostępności.
6. **Klucz prywatny w env**: `\n` w `GOOGLE_PRIVATE_KEY` trzeba zamienić na nowe linie przy wczytywaniu. `.env` na VPS nie jest nadpisywany przez `deploy.sh`.
