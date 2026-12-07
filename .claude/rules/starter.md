# Zasady pracy (starter)

> Plik ze startera. Claude Code wczytuje go automatycznie z `.claude/rules/`, bez importu w `CLAUDE.md`.
> Zasady specyficzne dla projektu trzymaj w `CLAUDE.md`, a nie tutaj.

## 1. Test-Driven Development
Każda zmiana zachowania kodu przechodzi przez cykl:
1. **Red**: najpierw test opisujący oczekiwane zachowanie. Uruchom go i upewnij się, że NIE przechodzi, i to z właściwego powodu.
2. **Green**: minimalny kod, po którym test przechodzi.
3. **Refactor**: porządki, gdy testy są zielone.

- Nie zmieniaj ani nie usuwaj istniejących testów tylko po to, żeby przeszły. Jeśli test jest błędny, powiedz to wprost.
- Bez testu: konfiguracja, dokumentacja, czysto wizualne poprawki (zaznacz to w podsumowaniu).
- Komendy testów są w `.claude/project.json` (`test.all`, `test.changed`). Hook `tests-must-pass` uruchamia je, zanim zakończysz pracę.

## 2. Szybka weryfikacja (verifier)
Po zakończeniu feature'a lub poprawki uruchom subagenta `verifier` i przekaż mu cel zadania oraz listę zmienionych plików. Jeśli zgłosi **BLOKER**, napraw go przed oddaniem pracy.

## 3. Dziennik decyzji (ADR)
Decyzje, które za pół roku ktoś chciałby zrozumieć, zapisuj komendą `/adr` w `docs/adr/`. Chodzi o wybór biblioteki, strukturę danych, obejście ograniczenia albo odrzuconą alternatywę.
Przed większą zmianą przejrzyj istniejące ADR. Nie łam decyzji z ADR bez nowego ADR, który ją zastępuje.

## 4. Istniejący kod
- **Zachowaj funkcjonalność.** Refaktor i migracja nie mogą zmienić zachowania. Testy przed zmianą i po niej muszą dawać ten sam wynik.
- **Nie rozszerzaj zakresu.** Problemy w kodzie, którego nie dotyczy zadanie (lint, styl, dług technologiczny), wypisz na końcu i nie poprawiaj ich przy okazji.
- **Znane problemy.** Jeśli istnieje `.claude/known-failures.md`, testy z tej listy nie przechodziły już przed Twoją zmianą. Nie traktuj ich jako swojej regresji, ale nie dopisuj do listy nowych.
- **Dopasuj się do konwencji projektu**, nawet jeśli wolałbyś inne. Zmianę konwencji proponuj osobno.

## 5. Zakres i pytania
- Rób to, o co poproszono. Pomysły na dodatkowe usprawnienia wypisz na końcu, nie wdrażaj ich.
- Przy niejasnym wymaganiu zapytaj. Przy drobiazgu wybierz rozsądnie i zaznacz założenie.

## 6. Podsumowanie po pracy
Krótko: co zmieniono, jakie testy dodano, wynik verifiera, nowe ADR i otwarte kwestie.
