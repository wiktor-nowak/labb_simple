import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFolderImages } from "./imagekit";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("IMAGEKIT_PRIVATE_KEY", "private_test");
  fetchMock.mockReset();
});

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

describe("getFolderImages", () => {
  it("rzuca błąd, gdy brak IMAGEKIT_PRIVATE_KEY", async () => {
    vi.stubEnv("IMAGEKIT_PRIVATE_KEY", "");
    await expect(getFolderImages("LABB/x")).rejects.toThrow(
      "IMAGEKIT_PRIVATE_KEY is not set",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pyta API o obrazy z folderu, z autoryzacją Basic kluczem prywatnym", async () => {
    fetchMock.mockResolvedValue(jsonResponse([]));

    await getFolderImages("LABB/labb_equipment");

    const [url, init] = fetchMock.mock.calls[0];
    const parsed = new URL(String(url));
    expect(parsed.origin + parsed.pathname).toBe(
      "https://api.imagekit.io/v1/files",
    );
    expect(parsed.searchParams.get("path")).toBe("/LABB/labb_equipment");
    expect(parsed.searchParams.get("fileType")).toBe("image");
    expect(init?.headers).toEqual({
      Authorization: `Basic ${Buffer.from("private_test:").toString("base64")}`,
    });
  });

  it("nie dubluje ukośnika, gdy ścieżka już się nim zaczyna", async () => {
    fetchMock.mockResolvedValue(jsonResponse([]));

    await getFolderImages("/LABB/x");

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get("path")).toBe("/LABB/x");
  });

  it("zwraca adresy samych plików, pomijając foldery", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse([
        { type: "file", fileType: "image", url: "https://ik/a.jpg" },
        { type: "folder", url: "https://ik/sub" },
        { type: "file", fileType: "image", url: "https://ik/b.jpg" },
      ]),
    );

    await expect(getFolderImages("LABB/x")).resolves.toEqual([
      "https://ik/a.jpg",
      "https://ik/b.jpg",
    ]);
  });

  it("rzuca błąd z kodem i treścią odpowiedzi, gdy API zwróci błąd", async () => {
    fetchMock.mockResolvedValue(new Response("Forbidden", { status: 403 }));

    await expect(getFolderImages("LABB/x")).rejects.toThrow(
      "ImageKit list files failed: 403 Forbidden",
    );
  });
});
