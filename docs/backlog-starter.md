# Backlog startera

Propozycje z wdrożenia startera (zob. [ADR 0001](adr/0001-wdrozenie-startera.md)) odłożone na później. Kolejność wg stosunku zysku do wysiłku.

- [ ] **Porządek w `pnpm-workspace.yaml`** [szybkie]: w `allowBuilds` zostały placeholdery „set this to true or false” dla `sharp` i `unrs-resolver`. Ustawić `false`, zgodnie z `ignoredBuiltDependencies`, albo `true` dla `sharp`, jeśli optymalizacja obrazów Next ma go używać.
- [ ] **CI w GitHub Actions** [szybkie]: na PR i push do `main` uruchamiać `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck` i `pnpm build`. Repo: `origin` na GitHubie.
- [ ] **Prettier + `prettier-plugin-tailwindcss`** [średnie]: jeden styl i posortowane klasy Tailwinda. Dodać `eslint-config-prettier`. Przeformatowanie całego repo zrobić osobnym commitem. Potem w `.claude/project.json` ustawić format: `pnpm exec prettier --write {file}` (też dla `json`, `css`, `md`).
- [ ] **Vitest** [średnie]: testy dla `app/lib/*` (sprzęt, wynajem, routeVideo) i walidacji w `app/api/wynajem/route.ts`. Potem w `.claude/project.json` ustawić `test.all: pnpm exec vitest run`, `test.changed: pnpm exec vitest run --changed` i `test.mode: changed`.
