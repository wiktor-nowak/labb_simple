# Feature: kalendarz rezerwacji zsynchronizowany z Google Calendar

Status: **etapy 0, A, B i C zrobione** (C czeka na akceptację użytkownika). Realizacja etapami 0 → A → B → C. Po każdym etapie przerwa na akceptację użytkownika i osobny commit. Każdy etap przechodzi przez `/feature` (TDD + verifier).

## Cel

Klient widzi na stronie, kiedy studio jest zajęte (bez szczegółów), zaznacza wolny termin w widoku tygodnia i wysyła formularz rezerwacji. Rezerwacja trafia do Google Calendar jako **oczekująca**. Administrator zatwierdza ją albo odrzuca przyciskiem w mailu, bez panelu administracyjnego. Kalendarz Google jest **jedynym źródłem prawdy**: to, co w nim jest, blokuje termin, a usunięcie wydarzenia go zwalnia.

## Decyzje (ustalone z użytkownikiem 2026-12-07)

| Temat | Decyzja |
|---|---|
| Oczekująca rezerwacja | **Blokuje termin** na stronie, tak jak zatwierdzona |
| Bufor | **1 h przed i 1 h po** każdym wydarzeniu, także dodanym ręcznie w Google |
| Sąsiednie rezerwacje | **Mogą współdzielić godzinę buforu**: A 14–17 i B 18–20 są OK (17–18 to wspólny bufor) |
| Godziny otwarcia (zmiana 2026-12-08) | **8:00–22:00** (rezerwacja musi się zmieścić w tych godzinach; bufor może z nich wychodzić) |
| Krok wyboru (zmiana 2026-12-08) | Początek **co 15 min**, czas trwania **w pełnych godzinach** (np. 16:45–18:45) |
| Minimalny czas wynajmu | **1 h** |
| Horyzont | **do 3 miesięcy** w przód od dziś |
| Wyprzedzenie (2026-12-08) | Rezerwacja **najwcześniej na jutro** |
| Maile do klienta | **Tak**: potwierdzenie przyjęcia zgłoszenia, a potem mail o zatwierdzeniu albo odrzuceniu |
| Odrzucenie | **Usunięcie** wydarzenia z Google |
| Kalendarz | **Osobny, dedykowany** kalendarz na prywatnym koncie Google (nie Workspace) |
| Skrzynka (2026-12-08) | Maile do studia i klientów z obecnego **`GMAIL_USER`** |
| Formularz rezerwacji (2026-12-08) | Pola jak w `/wynajem` bez „preferowanego terminu” + **wymagana akceptacja regulaminu wynajmu i polityki prywatności** |
| Szkic formularza (2026-12-08) | „Zmień termin” zamyka panel, wpisane dane zostają do wysłania lub **2 dni** (`localStorage`, [ADR 0005](../adr/0005-formularz-rezerwacji-szkic-i-ochrona.md)) |
| Panel admina | **Nie** (na razie). Zarządzanie przez podpisane linki w mailu |
| Obecny `/wynajem` | **Bez zmian.** Nowy formularz w panelu na `/kalendarz` |
| Formularz rezerwacji (2026-12-08) | **Panel wysuwany z prawej** na `/kalendarz` zamiast osobnej strony `/rezerwacja` |
| Przycisk `ZAREZERWUJ` w headerze (2026-12-08) | Docelowo prowadzi do `/kalendarz`; przełączamy po etapie B |
| Czas na stronie (2026-12-08) | Zawsze polski, bez dopisku „czas polski”; bez biblioteki dat ([ADR 0004](../adr/0004-czas-i-cache-dostepnosci.md)) |

### Reguła zajętości (wspólna dla widoku i walidacji)

- Zajęty przedział = każde wydarzenie z kalendarza rozszerzone o ±1 h, a nakładające się lub stykające przedziały są scalane.
- Nowy zakres `[start, end)` jest dopuszczalny, gdy:
  - **nie przecina** żadnego zajętego przedziału (styk krawędzi to nie kolizja);
  - mieści się w 8:00–22:00 jednego dnia;
  - trwa pełne godziny (≥ 1 h), a początek leży na siatce 15 min;
  - wypada najwcześniej jutro i najpóźniej 3 miesiące od dziś.
- Te same warunki sprawdza UI (podczas zaznaczania) i serwer (przy wysyłce, bo dane mogły się zmienić).
- Uwzględniamy wydarzenia o statusie `confirmed` i `tentative`. **Pomijamy** `cancelled` i wydarzenia z „Pokaż jako: dostępny” (`transparency: transparent`). To pozwala wpisać w kalendarz notatkę z godzinami, która niczego nie blokuje.
- Wydarzenie całodniowe blokuje cały dzień **zawsze**, także z „Pokaż jako: dostępny”, bo Google tak je zapisuje domyślnie (zmiana 2026-12-08).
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

**Status: zrobiony (2026-12-08).** Różnice względem planu poniżej:

- czas: `app/lib/warsawTime.ts` (Intl, bez biblioteki), testy dni zmiany czasu są tam i w `availability.test.ts`;
- adapter ma na razie tylko `listEvents` (pobiera wyłącznie pola `status, transparency, start, end`); `createEvent`/`patchEvent`/`deleteEvent`/`getEvent` dochodzą w etapach B i C;
- cache 60 s w pamięci procesu (`app/lib/busyTime.ts`, `clearBusyTimeCache()`) zamiast `unstable_cache` z tagiem ([ADR 0004](../adr/0004-czas-i-cache-dostepnosci.md));
- `GET /api/dostepnosc` przyjmuje dni od poniedziałku bieżącego tygodnia do niedzieli tygodnia z ostatnim dniem horyzontu, maks. 42 dni;
- przycisk `ZAREZERWUJ TERMIN` otwiera `BookingPanel` (wysuwany z prawej, na razie tylko z wybranym terminem) zamiast prowadzić do `/rezerwacja`;
- `/kalendarz` ma `noindex` i nie ma go w menu ani w sitemapie do końca etapu B.
- poprawki po testach użytkownika (2026-12-08): siatka co 15 min, zaznaczenie zaokrąglane do pełnych godzin (jedno kliknięcie = 1 h, drugie wydłuża), rezerwacje od jutra, wydarzenia całodniowe zawsze blokują, jaśniejszy kolor zajętych i minionych pól. Zaznaczenie i zajęty czas rysowane jako kafelki nad siatką, dni niedostępne jako tło kolumny. Godziny skrócone do 8:00–22:00; kafelki zajętości przycinane do tych godzin.

Plan pierwotny:

1. **`app/lib/availability.ts`**: czysta logika, bez I/O:
   - `toBusyIntervals(events, bufferMinutes)`: filtrowanie (statusy, transparency), bufor, wydarzenia całodniowe, scalanie;
   - `validateRange(range, busy, now)`: zwraca listę błędów (kolizja, poza godzinami, < 1 h, poza siatką, przeszłość, > 3 mies.);
   - pomocnicze funkcje strefy `Europe/Warsaw` (np. przez `Intl.DateTimeFormat`, bez ciężkiej biblioteki dat; jeśli okaże się nieczytelne, rozważyć `date-fns-tz` i zapisać to w ADR).
   - **Testy:** 14–17 daje 13–18; scalanie nakładających się i stykających; A 14–17 + B 18–20 jest dopuszczalne (wspólny bufor); B 17:30–19 to kolizja; całodniowe; pominięcie `cancelled` i `transparent`; styk krawędzi to brak kolizji; granice 8:00 i 22:00 (pierwotnie 23:00); 30 min odrzucone, 60 min OK; 10:15 poza siatką; przeszłość; +3 mies. + 1 dzień odrzucone; **dni zmiany czasu** (ostatnia niedziela marca i października).
2. **`app/lib/googleCalendar.ts`**: cienki adapter: `listEvents(from, to)`, `createEvent`, `patchEvent`, `deleteEvent`, `getEvent`. Token z `google-auth-library`. Wydarzenia zawsze z `singleEvents=true` (rozwinięte cykliczne).
   - **Testy** (z zamockowanym `fetch`): poprawne URL/parametry, mapowanie odpowiedzi, obsługa 404/410 przy usuniętym wydarzeniu.
3. **`GET /api/dostepnosc?od=YYYY-MM-DD&do=YYYY-MM-DD`**: zwraca **wyłącznie** `{ busy: [{ start, end }] }` (ISO). Zakres maks. ok. 6 tygodni, w granicach horyzontu. Cache ok. 60 s (`revalidate` / `unstable_cache` z tagiem `availability`).
   - **Testy:** w odpowiedzi nie ma `summary`/`description`/`id`; zły lub zbyt szeroki zakres daje 400; błąd Google daje 502 z ogólnym komunikatem.
4. **Strona `/kalendarz`** + komponent `BookingCalendar` (client):
   - widok tygodnia (pon–nd), wiersze co 15 min od 8:00 do 22:00 (pierwotnie 30 min, do 23:00), nawigacja poprzedni/następny tydzień (w granicach horyzontu), na mobile widok jednego dnia z przełącznikiem;
   - zajęte bloki: `surface` + kreskowanie/halftone, etykieta mono „ZAJĘTE”. **Bez zieleni** (zieleń tylko dla akcji);
   - zaznaczenie: przeciąganie myszą (desktop/tablet); na dotyku **tap początek → tap koniec**. Zaznaczenie w kolorze `signal`, z podsumowaniem „pt 12.12, 14:00–17:00 (3 h)”;
   - niedozwolone zaznaczenie pokazuje komunikat z `validateRange`, a przycisk jest nieaktywny;
   - przycisk `ZAREZERWUJ TERMIN` prowadzi do `/rezerwacja?start=<ISO>&end=<ISO>`;
   - dostępność klawiaturą (strzałki + Enter/Spacja do zaznaczania), `aria-label` na komórkach;
   - nawigacja: link w Header i sitemap. *Do decyzji przy etapie A: czy przycisk `ZAREZERWUJ` w headerze ma od razu kierować do `/kalendarz`.*
   - **Testy:** czysta funkcja `selectionToRange(anchorCell, currentCell)` (odwrotny kierunek, zaokrąglanie do siatki) + test komponentu: kliknięcie zajętej komórki nie zaznacza, poprawne zaznaczenie aktywuje przycisk z właściwym href.

## Etap B: formularz w panelu i wydarzenie oczekujące

**Status: zrobiony (2026-12-08).** Różnice względem planu poniżej:

- szkic formularza w `localStorage` na 2 dni zamiast cookies ([ADR 0005](../adr/0005-formularz-rezerwacji-szkic-i-ochrona.md));
- mail do studia nie ma jeszcze przycisków ZATWIERDŹ / ODRZUĆ (etap C), tylko przycisk do wydarzenia w Google; zatwierdzanie do etapu C ręczne w kalendarzu;
- maile w HTML z formatek w `app/emails/` (jasny układ, logo PNG z `public/images`, ikony w stopce jako emotikony) oraz w wersji tekstowej; przyciski „Zarządzaj (swoją) rezerwacją” prowadzą na razie na stronę główną, w etapie C na stronę zarządzania rezerwacją;
- wybrany termin też zapamiętywany w `localStorage` na 2 dni i przywracany po powrocie na `/kalendarz`;
- przycisk `ZAREZERWUJ` w headerze prowadzi do `/kalendarz`; `/kalendarz` jest w sitemapie i bez `noindex`. Przyciski „Zarezerwuj” w `StudioActions` i `PricingDialog` też prowadzą do `/kalendarz`, a `/wynajem` zostaje jako formularz ogólnego zapytania;
- polityka prywatności uzupełniona o Kalendarz Google, Gmail, szkic w przeglądarce, IP do limitu zgłoszeń i prawa osób (do przeglądu prawnego);
- przy otwarciu panelu zaznaczenie jest zatwierdzane, więc po „Zmień termin” kliknięcie zaczyna nowe zaznaczenie.

Plan pierwotny:

5. **Formularz w `BookingPanel`** (zamiast strony `/rezerwacja`, decyzja 2026-12-08): nowy `RezerwacjaForm` (wzorowany na `WynajemForm`, wspólna walidacja z `app/lib/wynajem.ts`):
   - termin z zaznaczenia w kalendarzu, pokazany tylko do odczytu; „zmień termin” zamyka panel;
   - po wysłaniu: podziękowanie w panelu i odświeżenie zajętości kalendarza;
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
   6. `clearBusyTimeCache()`;
   7. Jeśli mail się nie wyśle, wydarzenie zostaje, błąd trafia do logów, a klient dostaje sukces z dopiskiem. Jeśli nie powstanie wydarzenie, maili nie wysyłamy, klient dostaje 500.
   - Prosty limit zgłoszeń z jednego IP (w pamięci, np. 5/h): ochrona kalendarza przed spamem.
   - Na koniec etapu: link do `/kalendarz` w Header (przycisk `ZAREZERWUJ`) i w sitemapie, zdjęcie `noindex`.
   - **Testy:** `buildPendingEvent(payload, range)` (tytuł, opis, extendedProperties, czasy w strefie Warszawy); 400 przy złych danych lub zakresie; 409 przy kolizji; honeypot wypełniony daje udawany sukces bez wydarzenia; kolejność efektów (bez wydarzenia nie ma maili).

## Etap C: zatwierdzanie i odrzucanie z maila

**Status: zrobiony (2026-12-08).** Zakres rozszerzony o zarządzanie rezerwacją przez klienta ([ADR 0006](../adr/0006-zarzadzanie-rezerwacja-podpisanymi-linkami.md)). Różnice względem planu poniżej:

- zamiast osobnych linków ZATWIERDŹ / ODRZUĆ jest jeden **link do zarządzania** dla studia i jeden dla klienta: `/rezerwacja/zarzadzaj?id&r=studio|klient&exp&sig`, podpis `HMAC-SHA256(BOOKING_SECRET, "{rola}.{id}.{exp}")`;
- studio: oczekująca → „Zatwierdź” / „Odrzuć”, zatwierdzona → „Odwołaj” (usunięcie + mail do klienta) (decyzja 2026-12-08);
- klient: „Odwołaj” (od razu usuwa wydarzenie, mail do obu stron) i „Zmień termin” (wybór w `/kalendarz` z linkiem; własna rezerwacja nie blokuje; nowy termin wraca do statusu oczekującej), obie do **2 dni kalendarzowych przed dniem rezerwacji** (decyzje 2026-12-08);
- akcje idą przez `POST /api/rezerwacja/zarzadzaj`, strona tylko czyta kalendarz;
- `extendedProperties` przechowuje też telefon, zgodę na telefon, potrzebę i dodatki; starsze wydarzenia działają bez nich;
- zatwierdzenie nie wysyła maila do studia (to studio je wykonało);
- studio też zmienia termin przez system (link studia → `/kalendarz`): status bez zmian, mail do klienta (decyzja 2026-12-08);
- linki ważne do końca dnia rezerwacji, odnawiane mailem przy każdej zmianie terminu przez stronę (stare działają do swojej daty); ręczne przeniesienie w Google nie wysyła maili, a zajętość odświeża się w ciągu minuty (decyzja 2026-12-08);
- przycisk adresu w stopce maili prowadzi do `https://maps.app.goo.gl/T9YwaCZp82WUMUY27`.

Plan pierwotny:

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
