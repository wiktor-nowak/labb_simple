---
description: Nowy feature w cyklu plan → szybki pre-check → TDD → weryfikacja
argument-hint: <opis feature'a>
---

Feature: $ARGUMENTS

**1. Plan (krótko)**
Przeczytaj powiązany kod i ADR z `docs/adr/`. Przedstaw plan w max ~8 punktach: co się zmieni, które pliki, jakie zachowania przetestujesz.

**2. Szybki pre-check**
Pod planem dopisz 2–3 najbardziej prawdopodobne ryzyka (co może pójść nie tak, co może zepsuć istniejący kod). Jeśli któreś zmienia plan — popraw plan.
Zapytaj mnie o akceptację. Nie pisz kodu przed akceptacją.

**3. TDD**
Dla każdego zachowania z planu:
- RED: test (możesz użyć subagenta `test-writer`), uruchom, potwierdź właściwy fail,
- GREEN: minimalna implementacja,
- REFACTOR: porządki przy zielonych testach.

**4. Weryfikacja**
Uruchom subagenta `verifier` z celem feature'a i listą zmienionych plików. Napraw BLOKERY.

**5. Decyzje**
Jeśli po drodze podjąłeś decyzję wartą zapamiętania — zapisz ADR (`/adr`).

**6. Podsumowanie** zgodnie z `.claude/rules/starter.md` (sekcja 6).
