# Konfiguracja Google Calendar dla kalendarza rezerwacji

Strona łączy się z dedykowanym kalendarzem studia przez **konto serwisowe** Google. Konto serwisowe to „robot” z własnym adresem e-mail, któremu udostępniasz jeden kalendarz. Nie dostaje dostępu do Twojej poczty ani innych kalendarzy.

Konfigurację robi się raz. Zajmuje ok. 10 minut.

## 1. Projekt w Google Cloud i włączenie API

1. Wejdź na <https://console.cloud.google.com/> i zaloguj się kontem, na którym jest kalendarz studia.
2. U góry kliknij wybór projektu, potem **Nowy projekt**. Nazwa np. `labb-studio`, organizacja: „Brak organizacji”. Kliknij **Utwórz** i przełącz się na nowy projekt.
3. Menu ☰ → **Interfejsy API i usługi** → **Biblioteka**. Wyszukaj **Google Calendar API** i kliknij **Włącz**.

Calendar API jest bezpłatne. Nie trzeba podpinać karty ani włączać rozliczeń.

## 2. Konto serwisowe i klucz

1. Menu ☰ → **Uprawnienia i administracja** → **Konta usługi** → **Utwórz konto usługi**.
2. Nazwa np. `labb-kalendarz`. Kliknij **Utwórz i kontynuuj**. Ról w projekcie nie nadawaj, tylko kliknij **Gotowe**.
3. Kliknij utworzone konto. Skopiuj jego **adres e-mail** (kończy się na `.iam.gserviceaccount.com`). Przyda się w krokach 3 i 4.
4. Zakładka **Klucze** → **Dodaj klucz** → **Utwórz nowy klucz** → **JSON**. Plik pobierze się na dysk.

> Plik JSON to hasło do kalendarza. Nie wysyłaj go mailem i nie wrzucaj do repozytorium. Po przepisaniu wartości do `.env` (krok 4) usuń go albo przechowuj w menedżerze haseł.
>
> Jeśli zobaczysz błąd „Tworzenie klucza konta usługi jest wyłączone” (polityka `iam.disableServiceAccountKeyCreation`), wróć do tej instrukcji i napisz, bo trzeba wtedy zmienić politykę organizacji. Na prywatnym koncie bez organizacji ten błąd nie występuje.

## 3. Udostępnienie kalendarza kontu serwisowemu

1. Otwórz <https://calendar.google.com/> na koncie studia.
2. Przy **dedykowanym kalendarzu rezerwacji** (lista po lewej) kliknij ⋮ → **Ustawienia i udostępnianie**.
3. Sekcja **Udostępnij określonym osobom lub grupom** → **Dodaj osoby i grupy**. Wklej e-mail konta serwisowego i wybierz uprawnienie **Wprowadzanie zmian i wyświetlanie wszystkich szczegółów wydarzeń** (w starszej wersji Google Calendar: **Wprowadzanie zmian w wydarzeniach**). Nie wybieraj wariantu, który pokazuje wydarzenia prywatne tylko jako zajęte: aplikacja musi czytać szczegóły wydarzeń, żeby rozpoznawać i zatwierdzać rezerwacje. Kliknij **Wyślij**.
4. Niżej, w sekcji **Integracja kalendarza**, skopiuj **Identyfikator kalendarza** (np. `abc123…@group.calendar.google.com`).

Udostępniaj **tylko** kalendarz rezerwacji. Wszystko, co się w nim znajdzie, strona pokaże klientom jako „zajęte” (bez szczegółów). Notatki, które nie mają blokować studia, oznaczaj w wydarzeniu jako **Pokaż jako: dostępny**.

## 4. Zmienne w `.env`

Uzupełnij `.env` lokalnie i na serwerze (wzór w `.env.example`):

| Zmienna | Skąd |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | pole `client_email` z pliku JSON (to samo co w kroku 2.3) |
| `GOOGLE_PRIVATE_KEY` | pole `private_key` z pliku JSON, **w cudzysłowie, w jednej linii**, ze znakami `\n` tak jak w pliku |
| `GOOGLE_CALENDAR_ID` | identyfikator z kroku 3.4 |
| `BOOKING_SECRET` | losowy ciąg min. 32 znaków, np. wynik `openssl rand -hex 32` (Git Bash) |
| `SITE_URL` | `https://labbstudio.pl` na serwerze, `http://localhost:3000` lokalnie |

Przykład (wartości zmyślone):

```
GOOGLE_SERVICE_ACCOUNT_EMAIL=labb-kalendarz@labb-studio.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC...\n-----END PRIVATE KEY-----\n"
GOOGLE_CALENDAR_ID=abc123def456@group.calendar.google.com
BOOKING_SECRET=9f2c...(64 znaki hex)
SITE_URL=https://labbstudio.pl
```

Na serwerze `.env` leży w katalogu aplikacji (`DEPLOY_PATH`). `deploy.sh` go nie nadpisuje. Po zmianie zrób restart: `pm2 restart labb-studio`.

## 5. Sprawdzenie

Gdy będzie gotowy etap A (strona `/kalendarz`), wydarzenie dodane ręcznie w kalendarzu rezerwacji pojawi się na stronie jako zajęty blok z godziną zapasu przed i po (z opóźnieniem do ok. 1 minuty).

Jeśli konfiguracji brakuje albo jest błędna, serwer zapisze w logach komunikat z nazwą brakującej zmiennej, np. `Brak konfiguracji Google Calendar: GOOGLE_CALENDAR_ID`.

## Odwołanie dostępu

Wystarczy usunąć e-mail konta serwisowego z udostępniania kalendarza (krok 3) albo usunąć klucz w Google Cloud (krok 2, zakładka **Klucze**).
