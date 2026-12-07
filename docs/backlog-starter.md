# Backlog

## Do zrobienia

- [ ] **Kalendarz rezerwacji z Google Calendar**: pełny plan, decyzje i kryteria testów w [backlog/kalendarz-rezerwacji.md](backlog/kalendarz-rezerwacji.md). Etapy 0 → A → B → C.

## Zrobione

Propozycje z wdrożenia startera ([ADR 0001](adr/0001-wdrozenie-startera.md), [ADR 0002](adr/0002-narzedzia-jakosci.md)):

- [x] Porządek w `pnpm-workspace.yaml` (`allowBuilds: false` dla `sharp` i `unrs-resolver`).
- [x] Prettier + `prettier-plugin-tailwindcss` + `eslint-config-prettier`, przeformatowane repo.
- [x] Vitest + Testing Library, testy istniejącej logiki i komponentów.
- [x] CI w GitHub Actions: format, lint, typecheck, testy, build.

## Pomysły na później

- Testy karuzel (`EquipmentCarousel`, `FurnitureCarousel`) i `Hero`: animacje, gesty i `matchMedia` wymagają większej ilości mocków. Warto, gdy będą zmieniane.
- 1–3 smoke testy Playwright (strona główna, `/wynajem` z wysyłką formularza na zamockowanym API).
