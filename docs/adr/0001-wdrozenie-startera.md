# 0001. Wdrożenie startera Claude Code

- **Data:** 2026-12-07
- **Status:** Przyjęty

## Kontekst
Projekt to Next.js 16 (App Router), React 19, TypeScript (`strict`) i Tailwind v4 na pnpm 11, wdrażany przez `deploy.sh` na VPS (standalone + PM2). Jedyny backend to `app/api/wynajem` (nodemailer/Gmail), bez bazy danych.

Stan przed wdrożeniem:
- testy: brak frameworka i plików testowych;
- lint: ESLint 9 + `eslint-config-next`, 2 błędy `react-hooks/set-state-in-effect` w `app/components/Hero.tsx`;
- typecheck: 0 błędów, ale bez skryptu w `package.json`;
- formatter i CI: brak;
- konfiguracja agentów: `CLAUDE.md` (bez zmian), `.claude/settings.local.json` (same uprawnienia), skill `screenshot-fix`, `GLOSSARY.md`.

## Decyzja
Wdrażamy profil `core` startera: reguły w `.claude/rules/`, hooki guard-commands, protect-files, format-lint i tests-must-pass, agenci verifier i test-writer, komendy `/feature`, `/bug` i `/adr`.

Ustawienia w `.claude/project.json`:
- **format/lint** dla `ts, tsx, js, jsx, mjs, cjs`: `pnpm exec eslint --fix {file}` / `pnpm exec eslint {file}`. Pliki `json` i `css` są wyłączone, bo ESLint nie ma dla nich konfiguracji.
- **test.mode: `off`**, bo projekt nie ma testów. Do zmiany na `changed` po dodaniu Vitesta (backlog).
- **protectedPaths:** puste. `.env` chroni wbudowana reguła hooka.

Wdrożone od razu (zachowanie aplikacji bez zmian, lint i typecheck sprawdzone przed i po):
1. Skrypt `typecheck` (`tsc --noEmit`) w `package.json`.
2. `.env.example` (4 klucze, z wyjątkiem w `.gitignore`), `engines.node >=24` i `.nvmrc`.
3. Hero.tsx: `matchMedia` przez `useSyncExternalStore`, a reset slajdu przy zmianie zestawu zdjęć przez korektę stanu w trakcie renderu. Lint jest zielony.
4. README zamiast boilerplate'u create-next-app.

Odłożone do `docs/backlog-starter.md`: Prettier + plugin Tailwinda, Vitest, CI w GitHub Actions, porządek w `pnpm-workspace.yaml`.

Weryfikator i hooki nie uruchamiają `next build` ani dev servera. To preferencja autora: buildy uruchamia sam.

## Rozważane alternatywy
- **Biome zamiast ESLint:** odrzucony, bo nie pokrywa reguł `react-hooks` (w tym reguł kompilatora React) ani `@next/eslint-plugin` z `eslint-config-next`.
- **test.mode `changed`/`all` od razu:** bez frameworka testów hook nic by nie robił. Ustawienie `off` mówi wprost, jaki jest stan.
- **Wpis `.env` w protectedPaths:** odrzucony, bo jako regex bez kotwic blokował też `.env.example`, a `.env` jest i tak chroniony.

## Konsekwencje
- Każda edycja pliku JS/TS jest od razu lintowana, a błędy wracają do agenta. Lint musi więc pozostać zielony.
- Zasada TDD z `.claude/rules/starter.md` obejmie w praktyce tylko logikę (`app/lib`, `app/api`) i dopiero po dodaniu Vitesta. Zmiany czysto wizualne są z niej zwolnione.
- Bez formattera styl kodu nie jest wymuszany. `eslint --fix` poprawia tylko to, co ma autofix.
