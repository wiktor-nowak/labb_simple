# 0006. Zarządzanie rezerwacją przez podpisane linki dla studia i klienta

- **Data:** 2026-12-08
- **Status:** Przyjęty

## Kontekst
Etap C ([backlog](../backlog/kalendarz-rezerwacji.md)) miał dać studiu zatwierdzanie i odrzucanie rezerwacji z maila, bez panelu admina i bez logowania ([ADR 0003](0003-kalendarz-google-zrodlem-prawdy.md)). Użytkownik rozszerzył go o klienta: odwołanie rezerwacji i zmianę terminu do 2 dni przed jej dniem, a studiu dodał odwoływanie zatwierdzonych rezerwacji. Linki trafiają do skrzynek pocztowych, których skanery same otwierają adresy.

## Decyzja
- **Jeden link do zarządzania na rolę** zamiast osobnego linku na każdą akcję: `/rezerwacja/zarzadzaj?id&r=studio|klient&exp&sig`. Podpis to `HMAC-SHA256(BOOKING_SECRET, "{rola}.{id}.{exp}")`, sprawdzany przez `timingSafeEqual`. Link wygasa o północy kończącej dzień rezerwacji, z którym go wysłano (`linkExpiry` w `app/lib/bookingLink.ts`). Każda zmiana terminu przez stronę, przez studio albo klienta, wysyła nowe linki z ważnością liczoną od nowego dnia (decyzja 2026-12-08, zastąpiła pierwotne „koniec terminu + 3 miesiące”).
- **Rola decyduje o akcjach** (`allowedActions` w `app/lib/bookingActions.ts`). Studio: oczekująca → zatwierdź / odrzuć, zatwierdzona → odwołaj, a w obu przypadkach zmień termin, bez limitu dni. Status rezerwacji się nie zmienia, a klient dostaje mail z nowym terminem. Klient: odwołaj / zmień termin, tylko do końca dnia, który wypada 2 dni kalendarzowe przed dniem rezerwacji (czas polski).
- **Strona tylko czyta, zmienia wyłącznie POST** (`/api/rezerwacja/zarzadzaj`), który sprawdza podpis jeszcze raz. Odrzucenie i odwołanie wymagają w interfejsie potwierdzenia.
- **Odwołanie i odrzucenie usuwają wydarzenie**, więc termin od razu się zwalnia. Zmiana terminu przesuwa to samo wydarzenie (`PATCH`, to samo id). Zmiana przez klienta przywraca mu status oczekującej, a zmiana przez studio zostawia status. Przy sprawdzaniu nowego terminu pomijane jest przenoszone wydarzenie, także w `/api/dostepnosc` z linkiem.
- **Najpierw kalendarz, potem maile.** Nieudany mail nie cofa zmiany. Bez `BOOKING_SECRET` lub `SITE_URL` maile idą z linkiem do strony głównej zamiast do zarządzania.
- Dane potrzebne w późniejszych krokach (telefon, zgoda na telefon, potrzeba, dodatki) są w `extendedProperties.private` wydarzenia. Status czytamy z `labbStatus`, nie z tytułu ani koloru.

## Rozważane alternatywy
- **Osobne linki ZATWIERDŹ / ODRZUĆ (plan pierwotny):** więcej przycisków w mailu i więcej podpisów, a i tak potrzebna była strona dla klienta. Jeden link na rolę obsługuje obie strony tak samo.
- **Panel admina z logowaniem:** odłożony przy planowaniu. Link w skrzynce studia daje to samo bez kont i haseł.
- **Zmiana terminu jako prośba tekstowa do studia:** prostsza, ale użytkownik wybrał samodzielny wybór nowego terminu w kalendarzu.
- **Link ważny 3 miesiące po terminie:** działał po ręcznym przeniesieniu w Google, ale żył długo po wynajmie. Użytkownik wybrał ważność do końca dnia rezerwacji, odnawianą przy zmianie terminu przez stronę.
- **Unieważnianie starych linków po zmianie terminu** (licznik wersji w wydarzeniu): odrzucone, stare linki działają do swojej daty i pokazują aktualny stan.
- **Limit 48 godzin zamiast dni kalendarzowych:** użytkownik wybrał dni kalendarzowe, prostsze do zakomunikowania („do środy”).

## Konsekwencje
- Kto ma link, ten ma uprawnienia jego roli: przekazany dalej mail studia pozwala zatwierdzać. Linku nie da się unieważnić pojedynczo. Zmiana `BOOKING_SECRET` unieważnia wszystkie naraz.
- Po zmianie terminu stary link dalej działa (do swojej daty ważności) i pokazuje aktualny stan rezerwacji. Nowy link przychodzi mailem.
- **Przeniesienie wydarzenia ręcznie w Kalendarzu Google niczego nie wysyła** (decyzja 2026-12-08): wydarzenia nie mają uczestników, a aplikacja nie śledzi zmian w kalendarzu. Zajętość na stronie odświeża się najpóźniej po minucie, a strona rezerwacji i limit zmian liczą się z faktycznego czasu wydarzenia. W opisie wydarzenia zostaje stara linia „TERMIN”. Klienta studio powiadamia samo.
- Link wygasa z końcem dnia rezerwacji z chwili wysyłki. Rezerwacja przeniesiona ręcznie w Google na późniejszy dzień zostaje bez działającego linku po dniu starego terminu, a nowy mail nie wyjdzie. W takim wypadku studio kontaktuje się z klientem samo.
- Zmiana terminu przez studio nie ma limitu 2 dni, ale nowy termin podlega zwykłym regułom rezerwacji: najwcześniej od jutra, w godzinach otwarcia i w horyzoncie.
- Zatwierdzenie i zmiana terminu przepisują górę opisu wydarzenia (nagłówek i plan). Zostaje wszystko od linii „TERMIN” w dół, więc ręczne notatki trzeba dopisywać na końcu opisu.
- Ręczne zmiany w Kalendarzu Google (np. usunięcie `[OCZEKUJE]` z tytułu) nie zmieniają `labbStatus`, więc strona dalej uzna rezerwację za oczekującą. Zatwierdzać trzeba przez link.
- Regulamin wynajmu mówi o bezpłatnym odwołaniu do 24 h przed terminem, a samodzielne odwołanie na stronie działa do 2 dni przed. Później klient musi zadzwonić. Do uzgodnienia przez studio.
- Wyścig dwóch zmian na ten sam termin i nieatomowość sprawdzenia z zapisem są jak w [ADR 0005](0005-formularz-rezerwacji-szkic-i-ochrona.md).
