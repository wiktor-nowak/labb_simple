# LABB Studio: strona www

Strona studia foto-wideo do wynajęcia w centrum Bielska-Białej. Next.js (App Router), TypeScript i Tailwind CSS v4, treść po polsku.

Wytyczne projektowe i konwencje kodu są w [`CLAUDE.md`](CLAUDE.md), a słownik pojęć domenowych w [`GLOSSARY.md`](GLOSSARY.md).

## Wymagania

- Node 24 (zob. `.nvmrc`)
- pnpm 11 (wersja przypięta w `packageManager`, najlepiej przez `corepack enable`)

## Start

```bash
pnpm install
cp .env.example .env   # uzupełnij klucze ImageKit i Gmail
pnpm dev               # http://localhost:3000
```

## Komendy

| Komenda | Co robi |
|---|---|
| `pnpm dev` | serwer deweloperski |
| `pnpm build` | build produkcyjny (`output: "standalone"`) |
| `pnpm start` | uruchamia zbudowaną aplikację |
| `pnpm lint` | ESLint (`eslint-config-next`) |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm format` / `pnpm format:check` | Prettier (z sortowaniem klas Tailwinda) |
| `pnpm test` / `pnpm test:watch` | Vitest (testy obok kodu: `*.test.ts`, `*.test.tsx`) |

CI (GitHub Actions) na każdym PR i pushu do `main` uruchamia: format:check, lint, typecheck, test i build.

## Zmienne środowiskowe

Pełna lista z opisami jest w [`.env.example`](.env.example):

- `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`: zdjęcia z ImageKit
- `GMAIL_USER`, `GMAIL_APP_PASSWORD`: wysyłka formularza rezerwacji (`app/api/wynajem`)
- `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `GOOGLE_CALENDAR_ID`: kalendarz rezerwacji w Google Calendar ([instrukcja konfiguracji](docs/google-calendar-setup.md))
- `BOOKING_SECRET`, `SITE_URL`: podpisane linki „Zarządzaj rezerwacją” w mailach (studio i klient)

Zmienne kalendarza są czytane dopiero przy pierwszym użyciu, więc reszta strony buduje się i działa bez nich.

## Struktura

- `app/`: strony (każdy katalog to trasa: `studio`, `sprzet`, `wynajem`, `kontakt`, `jak-dotrzec`, regulaminy, polityka prywatności)
- `app/components/`: wspólne komponenty UI
- `app/lib/`: dane i logika (sprzęt, wynajem, ImageKit, kontakt)
- `app/api/wynajem/`: endpoint formularza rezerwacji (nodemailer)
- `public/`: fonty, grafiki i favicony
- `deploy/nginx.conf`: konfiguracja nginx na VPS
- `email/`: stopka mailowa (HTML)
- `docs/adr/`: dziennik decyzji architektonicznych

## Deploy

`deploy.sh` buduje aplikację, składa paczkę standalone, wysyła ją przez `rsync` na VPS i przeładowuje proces przez PM2 (`ecosystem.config.js`). Przed uruchomieniem ustaw `SERVER_USER`, `SERVER_HOST` i `DEPLOY_PATH`. Plik `.env` na serwerze nie jest nadpisywany.
