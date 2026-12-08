// @vitest-environment happy-dom
// Characterization of the toast in src/toast.ts (toast, placeToast and the document-level close listener).
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Api } from "../src/api";
import { book, click, el, launch, settle, teardown, text, warmUp } from "./helpers/app";

beforeAll(warmUp);
afterEach(teardown);

const LIST = { "mybooksort.viewMode": "list" };
const more = (id: number) => el(`row-more-${id}`);
const menuItem = (id: number, act: string) => el(`row-menu-${id}`).querySelector<HTMLElement>(`[data-act="${act}"]`)!;
const toastEl = () => el("toast");
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe("toast at home", () => {
  it("is hidden at start, in the content column right before the warning banner", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("A"))) });
    expect(toastEl().hidden).toBe(true);
    expect(toastEl().getAttribute("role")).toBe("status");
    expect(toastEl().getAttribute("aria-live")).toBe("polite");
    expect(toastEl().nextElementSibling!.id).toBe("banner-warning");
  });

  it("a plain message shows at once and hides after 4.5 seconds", async () => {
    await launch({ storage: LIST, seed: async (api) => { await api.addBook(book("A")); await api.trashBook(1); } });
    document.querySelector<HTMLElement>('.tab[data-view="trash"]')!.click();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await click(more(1));
    await click(menuItem(1, "restore"));
    expect(toastEl().hidden).toBe(false);
    expect([...toastEl().children].map((c) => [c.tagName, c.textContent])).toEqual([["SPAN", text("toast.restored", { title: "A" })]]);
    vi.advanceTimersByTime(4499);
    expect(toastEl().hidden).toBe(false);
    vi.advanceTimersByTime(1);
    expect(toastEl().hidden).toBe(true);
  });

  it("a message with an action has its button and stays 7 seconds", async () => {
    await launch({ storage: LIST, seed: async (api) => void (await api.addBook(book("A"))) });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await click(more(1));
    await click(menuItem(1, "trash"));
    expect([...toastEl().children].map((c) => [c.tagName, c.textContent])).toEqual([
      ["SPAN", text("toast.trashed", { title: "A" })],
      ["BUTTON", text("action.undo")],
    ]);
    expect(toastEl().querySelector("button")!.getAttribute("type")).toBe("button");
    vi.advanceTimersByTime(6999);
    expect(toastEl().hidden).toBe(false);
    vi.advanceTimersByTime(1);
    expect(toastEl().hidden).toBe(true);
  });

  it("a new message replaces the old one and restarts the timer", async () => {
    await launch({ storage: LIST, seed: async (api) => { await api.addBook(book("A")); await api.addBook(book("B")); } });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await click(more(1));
    await click(menuItem(1, "trash"));
    vi.advanceTimersByTime(5000);
    await click(more(2));
    await click(menuItem(2, "trash"));
    expect(toastEl().querySelector("span")!.textContent).toBe(text("toast.trashed", { title: "B" }));
    vi.advanceTimersByTime(6999);
    expect(toastEl().hidden).toBe(false);
  });
});

describe("toast and dialogs", () => {
  /** Opens the edit form of book 1, removes the book behind the app's back, and saves: the save fails with a toast. */
  async function failInsideEditForm() {
    let db!: Api;
    await launch({ storage: LIST, seed: async (api) => { db = api; await api.addBook(book("A")); } });
    await click(more(1));
    await click(menuItem(1, "edit"));
    await db.trashBook(1);
    await db.purgeBook(1);
    el<HTMLFormElement>("book-form").requestSubmit();
    await settle();
  }

  it("a message while a dialog is open moves to the end of that dialog", async () => {
    await failInsideEditForm();
    const dlg = el<HTMLDialogElement>("book-dialog");
    expect(dlg.open).toBe(true);
    expect(toastEl().parentElement).toBe(dlg);
    expect(dlg.lastElementChild).toBe(toastEl());
    expect(toastEl().hidden).toBe(false);
    await nextFrame();
    expect(toastEl().textContent).toBe(text("toast.error", { error: "record not found" }));
  });

  it("when that dialog closes the toast goes back to its place, keeping its message", async () => {
    await failInsideEditForm();
    await nextFrame();
    await click(el("book-cancel"));
    expect(el<HTMLDialogElement>("book-dialog").open).toBe(false);
    expect(toastEl().parentElement!.classList.contains("content")).toBe(true);
    expect(toastEl().nextElementSibling!.id).toBe("banner-warning");
    expect(toastEl().hidden).toBe(false);
    expect(toastEl().textContent).toBe(text("toast.error", { error: "record not found" }));
  });

  it("a toast already showing stays where it is when a dialog opens", async () => {
    await launch({ storage: LIST, seed: async (api) => { await api.addBook(book("A")); await api.addBook(book("B")); } });
    await click(more(1));
    await click(menuItem(1, "trash"));
    await click(el("row-title-2"));
    expect(el<HTMLDialogElement>("book-dialog").open).toBe(true);
    expect(toastEl().nextElementSibling!.id).toBe("banner-warning");
  });
});
