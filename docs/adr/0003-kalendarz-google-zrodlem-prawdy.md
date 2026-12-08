# 0003. Rezerwacje w Google Calendar, bez własnej bazy

- **Data:** 2026-12-07
- **Status:** Przyjęty

## Kontekst
Strona ma pokazywać zajętość studia, przyjmować rezerwacje na konkretne godziny i pozwalać je zatwierdzać. Studio już prowadzi grafik w Google Calendar (osobny kalendarz na prywatnym koncie Google) i chce, żeby zmiany w nim, także ręczne (dodanie, usunięcie), od razu odbijały się na stronie. Projekt to „prosta” wersja strony bez bazy danych (zob. `CLAUDE.md`), a plan feature'a jest w [backlogu](../backlog/kalendarz-rezerwacji.md).

## Decyzja
- **Google Calendar jest jedynym źródłem prawdy.** Aplikacja nie ma własnej bazy rezerwacji. Dostępność liczy na bieżąco z wydarzeń w kalendarzu (z krótkim cache), więc usunięcie wydarzenia w Google zwalnia termin bez webhooków i synchronizacji.
- **Dostęp przez konto serwisowe** z kluczem JSON (`google-auth-library`, klient `JWT`), z zakresem tylko `calendar.events`. Kalendarz jest udostępniony kontu z uprawnieniem „Wprowadzanie zmian w wydarzeniach”. REST Calendar API wołamy przez `fetch`, bez pakietu `googleapis`.
- **Status rezerwacji zapisany w wydarzeniu:**
  - oczekująca: `status: tentative` + `extendedProperties.private.labbStatus = "pending"`;
  - zatwierdzona: `status: confirmed` + `labbStatus = "confirmed"`;
  - odrzucona: wydarzenie usunięte.
- **Zatwierdzanie przez podpisany link w mailu:** HMAC-SHA256 z `BOOKING_SECRET` po `id`, akcji i czasie wygaśnięcia. Link otwiera stronę z przyciskiem, a zmiana następuje dopiero po POST. Samo otwarcie linku (GET) niczego nie zmienia.
- **Konfiguracja czytana leniwie** (`app/lib/bookingEnv.ts`). Brak zmiennych nie psuje buildu ani pozostałych stron, a błąd wymienia brakujące zmienne bez ujawniania wartości.

## Rozważane alternatywy
- **Własna baza (np. SQLite) + synchronizacja z Google:** dwa źródła prawdy, konflikty i webhooki (`events.watch` wymaga publicznego HTTPS i odnawiania kanałów). Za dużo jak na skalę jednego studia.
- **OAuth na koncie studia (refresh token):** token wygasa przy zmianie hasła albo braku użycia, a konto serwisowe tego problemu nie ma. Wada konta serwisowego: na prywatnym koncie nie może zapraszać uczestników, więc maile do klienta wysyłamy sami (nodemailer).
- **Pakiet `googleapis`:** bardzo duży, a potrzebujemy pięciu wywołań REST.
- **`freeBusy.query` zamiast listy wydarzeń:** daje tylko przedziały, bez informacji o „Pokaż jako: dostępny” per wydarzenie i bez `extendedProperties`. Lista wydarzeń daje pełną kontrolę, a szczegóły i tak nie wychodzą poza serwer.
- **Zatwierdzanie samym GET z linku:** skanery linków w poczcie (Gmail, Outlook Safe Links) zatwierdzałyby rezerwacje automatycznie.
- **Panel administracyjny:** odłożony. Na początek wystarczą linki w mailu i ręczna edycja w Google Calendar.

## Konsekwencje
- Każde wydarzenie w kalendarzu rezerwacji blokuje termin publicznie (z buforem ±1 h). Kalendarz musi być dedykowany, a niewiążące notatki trzeba oznaczać jako „dostępny”.
- Dostępność zależy od Google API. Przy awarii strona kalendarza pokaże błąd zamiast wolnych terminów (bezpieczniej niż pokazać fałszywie wolne).
- Wyścig dwóch zgłoszeń na ten sam termin jest możliwy (brak transakcji). Ogranicza go ponowne sprawdzenie przy wysyłce i ręczne zatwierdzanie.
- Klucz konta serwisowego to sekret. Leży tylko w `.env` (lokalnie i na VPS) i można go unieważnić w Google Cloud.
