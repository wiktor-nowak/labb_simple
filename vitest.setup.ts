import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom can't load another document; stop link clicks from trying to.
// Registered on window, so React's own handlers on the root still run first.
window.addEventListener("click", (event) => {
  if ((event.target as Element | null)?.closest?.("a[href]")) {
    event.preventDefault();
  }
});

// Globals are off, so Testing Library can't register its own cleanup.
afterEach(() => {
  cleanup();
});
