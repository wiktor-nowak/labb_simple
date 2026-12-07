---
paths:
  - "**/*.py"
---

# Skrypty Python

Python służy tu do pomocniczych skryptów, np. do przetwarzania danych. Nie jest głównym językiem projektu.

- Skrypty trzymaj w `scripts/py/`, chyba że projekt ma już inną konwencję. Zależności wpisuj w `scripts/py/requirements.txt` albo w `pyproject.toml`.
- Każdy skrypt ma `if __name__ == "__main__":`, argumenty z `argparse` i opis w docstringu na górze pliku.
- Logikę przetwarzania wydziel do funkcji bez efektów ubocznych (bez I/O), żeby dało się ją testować przez `pytest` w `scripts/py/tests/`.
- Ścieżki obsługuj przez `pathlib`, a pliki tekstowe otwieraj z jawnym `encoding="utf-8"`, bo na Windowsie domyślne kodowanie jest inne.
- Formatowanie i lint: Ruff (`ruff format`, `ruff check`), jeśli `.claude/project.json` nie mówi inaczej.
