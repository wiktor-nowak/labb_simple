# 0004. Czas polski przez Intl i cache dostępności w pamięci

- **Data:** 2026-12-08
- **Status:** Przyjęty

## Kontekst
Kalendarz rezerwacji (etap A, [backlog](../backlog/kalendarz-rezerwacji.md)) liczy godziny otwarcia, siatkę 15 min, bufor, wyprzedzenie i horyzont w czasie polskim. Serwer (VPS) działa w UTC, a przeglądarka klienta może być w dowolnej strefie. Polska zmienia czas dwa razy w roku, więc stałe przesunięcie +1 h nie wystarcza. Dostępność czytamy z Google Calendar ([ADR 0003](0003-kalendarz-google-zrodlem-prawdy.md)) i nie chcemy pytać Google przy każdym wejściu na stronę.

## Decyzja
- **Strefa `Europe/Warsaw` przez `Intl.DateTimeFormat`, bez biblioteki dat** (`app/lib/warsawTime.ts`). Momenty w czasie to liczby (epoch ms), daty kalendarzowe to napisy `YYYY-MM-DD`. Przeliczenie czasu polskiego na moment w czasie bierze przesunięcie strefy z Intl, z poprawką w okolicy zmiany czasu. Na stronie pokazujemy zawsze czas polski, bez dopisku.
- **Cache dostępności 60 s w pamięci procesu** (`app/lib/busyTime.ts`), z kluczem po zakresie dni i funkcją `clearBusyTimeCache()`, którą wywoła zapis rezerwacji (etap B).

## Rozważane alternatywy
- **`@date-fns/tz` / `date-fns-tz`:** czytelniejsze API, ale potrzebujemy kilku funkcji, które Intl daje w ok. 60 liniach. Użytkownik wolał nie dodawać zależności.
- **`unstable_cache` + `revalidateTag` z Next:** API oznaczone jako niestabilne (w Next 16 zastępowane przez `"use cache"`), trudniejsze do testowania poza Next. Aplikacja działa jako jeden proces PM2, więc zwykła mapa w pamięci daje to samo.

## Konsekwencje
- Testy dni zmiany czasu pilnują poprawności (`warsawTime.test.ts`, `availability.test.ts`).
- Przy uruchomieniu kilku procesów (np. PM2 w trybie cluster) każdy miałby własny cache, a `clearBusyTimeCache()` czyściłby tylko jeden. Zmiana z Google Calendar i tak pojawi się po najwyżej 60 s, a serwer przed zapisem rezerwacji sprawdza dostępność bez cache.
