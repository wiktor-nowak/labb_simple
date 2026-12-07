# 0002. Narzędzia jakości: Prettier, Vitest, CI

- **Data:** 2026-12-07
- **Status:** Przyjęty

## Kontekst
Po wdrożeniu startera ([ADR 0001](0001-wdrozenie-startera.md)) projekt nie miał formattera, testów ani CI. Hook testów był wyłączony, a zasada TDD nie miała na czym działać. Planowany kalendarz rezerwacji ([backlog](../backlog/kalendarz-rezerwacji.md)) wprowadza logikę dat i integracje, które bez testów byłyby ryzykowne.

## Decyzja
- **Prettier** z domyślnymi ustawieniami (zgodnymi z dotychczasowym stylem) + `prettier-plugin-tailwindcss` (`tailwindStylesheet: ./app/globals.css`, bo theme v4 żyje w CSS) + `eslint-config-prettier`.
  - Poza formatowaniem zostają `.claude/` (pliki startera mają pozostać identyczne ze starterem) i `*.md` (w tym nietykany `CLAUDE.md`).
  - `.gitattributes` z `eol=lf`, bo przy `core.autocrlf=true` na Windowsie `prettier --check` padałby po świeżym checkoucie.
- **Vitest 5** z dwoma projektami: `unit` (`*.test.ts`, środowisko node) i `dom` (`*.test.tsx`, jsdom + Testing Library + jest-dom). Testy leżą obok kodu. `TZ=Europe/Warsaw` w testach, żeby logika dat nie zależała od maszyny. Aliasy ścieżek przez natywne `resolve.tsconfigPaths` Vite 8.
  - `@types/node` podniesione do `^24` (wymóg peer Vitest 5, zgodne z `engines`).
- Hook testów: `test.mode: changed` (`vitest run --changed`).
- **CI** (`.github/workflows/ci.yml`): `format:check`, `lint`, `typecheck`, `test` i `build` na PR i push do `main`. Build w CI działa bez sekretów, bo strony łapią błędy ImageKit i budują puste galerie.
- **pnpm:** `allowBuilds: false` dla `sharp` i `unrs-resolver`. Obie paczki mają gotowe binarki, a skrypty i tak nie były uruchamiane.

## Rozważane alternatywy
- **Biome:** odrzucony (zob. ADR 0001), bo nie pokrywa reguł `react-hooks` i `@next`.
- **Jest:** wolniejszy i wymaga osobnej transformacji TS/ESM. Vitest korzysta z tej samej konfiguracji co Vite.
- **`vite-tsconfig-paths`:** zbędny, bo Vite 8 robi to natywnie.
- **Playwright od razu:** odłożony. Testy komponentów pokrywają obecne interakcje, a e2e zrobimy przy kalendarzu.

## Konsekwencje
- Testy istniejącego kodu (61) są **charakteryzujące**: utrwalają obecne zachowanie. Kontrola mutacją (zepsuta walidacja telefonu) wywróciła 14 z nich.
- Każda edycja pliku przechodzi przez Prettier + ESLint, a każda tura przez testy dotknięte zmianą.
- Karuzele i `Hero` nie mają testów (animacje, gesty) i są oznaczone w backlogu.
- `next/link` bez routera w jsdom loguje „navigation to another Document” w jednym teście `PricingDialog`. To nieszkodliwe.
