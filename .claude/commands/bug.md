---
description: Naprawa błędu - najpierw test odtwarzający, potem poprawka
argument-hint: <opis błędu>
---

Błąd: $ARGUMENTS

1. **Odtwórz** — znajdź przyczynę w kodzie. Jeśli opis jest zbyt ogólny, zapytaj o kroki do odtworzenia.
2. **Test** — napisz test, który odtwarza błąd i NIE przechodzi. Pokaż wynik.
3. **Napraw** — minimalna zmiana, po której test przechodzi i reszta testów jest zielona.
4. **Przyczyna** — jednym zdaniem: dlaczego błąd powstał i czy podobny może być gdzie indziej (sprawdź grepem).
5. **Weryfikacja** — subagent `verifier`.
6. Jeśli poprawka wymagała decyzji projektowej → `/adr`.
