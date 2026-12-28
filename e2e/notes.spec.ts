import type { Locator, Page } from "@playwright/test";
import {
  expect,
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  expectStored,
  loadDatabase,
  openStoredView,
  openView,
  PHONE,
  playerCard,
  sequentially,
  test,
  viewButton,
  viewRegion,
  WIDE,
  writeStored,
} from "./support.ts";

const NOTE_FIELD = { name: "Twoja notatka", exact: true } as const;
const NOTE = "Szybki, lewa noga\nDo obserwacji w zimie";

const brozekButton = (page: Page) => page.getByRole("button", { name: /^Paweł Brożek/u });

/** Finds the one player and opens his card. */
const openBrozek = async (page: Page) => {
  await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
  await brozekButton(page).click();
  return playerCard(page, "Paweł Brożek");
};

/** Opens the note field on a player whose card has no note yet. */
const addNote = async (card: Locator) => {
  await card.getByRole("button", { name: "Dodaj notatkę" }).click();
  return card.getByRole("textbox", NOTE_FIELD);
};

/** Notes of two players the synthetic database lacks: one with his stored name, one without. */
const missing = [
  {
    playerId: 990_001,
    text: "Obrońca z ligi czeskiej",
    name: "Jan Nowak",
    changedAt: "2026-11-01T10:00:00.000Z",
  },
  { playerId: 990_002, text: "Z listy", name: null, changedAt: "2026-10-01T10:00:00.000Z" },
];

test.describe("notes on players", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // A note belongs to the player, not to the own list: writing one does not add him, and leaving the
  // list does not delete it.
  test("keeps a note of a player off the list, and after he leaves the list", async ({ page }) => {
    await loadDatabase(page);
    const card = await openBrozek(page);
    const note = await addNote(card);
    await expect(note).toHaveValue("");
    await note.fill(NOTE);
    await expect(note).toHaveAttribute("maxlength", "20000");
    const add = card.getByRole("button", { name: "Dodaj do listy" });
    await expect(add).toBeVisible();
    await expect(card.getByRole("button", { name: "Dodaj notatkę" })).toHaveCount(0);
    await expectNoAxeViolations(page);
    await expectStored(page, "notes", {
      schemaVersion: 1,
      value: [{ text: NOTE, name: "Paweł Brożek" }],
    });
    await add.click();
    await card.getByRole("button", { name: "Na twojej liście" }).click();
    await expect(add).toBeVisible();
    await expect(note).toHaveValue(NOTE);
    // Emptied, the note is gone.
    await note.fill("");
    await expectStored(page, "notes", { value: [] });
  });

  // The field is named by the section's heading alone; the clear button asks first, and the card shows
  // when the note last changed, to the second.
  test("clears a note with its button after a question and shows its time", async ({ page }) => {
    await loadDatabase(page);
    const card = await openBrozek(page);
    const clear = card.getByRole("button", { name: "Wyczyść: Twoja notatka" });
    await expect(clear).toHaveCount(0);
    const note = await addNote(card);
    await note.fill(NOTE);
    await expect(card.locator(".note .note-date")).toHaveText(
      /^zmieniona \d{1,2} \S+ \d{4}, \d{2}:\d{2}:\d{2}$/u,
    );
    await clear.click();
    await expect(card.getByText("Wyczyścić notatkę?")).toBeVisible();
    await expectNoAxeViolations(page);
    await card.getByRole("button", { name: /^Anuluj/u }).click();
    await expect(clear).toBeFocused();
    await expect(note).toHaveValue(NOTE);
    await clear.click();
    await card.getByRole("button", { name: "Wyczyść", exact: true }).click();
    await expect(note).toHaveValue("");
    await expect(note).toBeFocused();
    await expectStored(page, "notes", { value: [] });
  });
});

test.describe("a stored note", () => {
  test.use(WIDE);

  test("does not take the focus when its card opens again", async ({ page }) => {
    await loadDatabase(page);
    const rows = page.locator("tbody button.who");
    await rows.nth(0).click();
    await addNote(playerCard(page));
    await rows.nth(1).click();
    await rows.nth(0).click();
    await expect(playerCard(page).getByRole("button", { name: "Dodaj notatkę" })).toBeVisible();
    await expect(playerCard(page).getByRole("textbox", NOTE_FIELD)).toHaveCount(0);
  });

  // Emptied, it leaves the store; its field must not leave from under the keyboard.
  test("keeps its field and the focus when emptied or cleared", async ({ page }) => {
    await loadDatabase(page);
    const card = await openBrozek(page);
    const note = await addNote(card);
    await sequentially([false, true], async (byButton) => {
      await note.fill(NOTE);
      await page.keyboard.press("Escape");
      await expect(card).toBeHidden();
      await openBrozek(page);
      await expect(note).toHaveValue(NOTE);
      if (byButton) {
        await card.getByRole("button", { name: "Wyczyść: Twoja notatka" }).click();
        await card.getByRole("button", { name: "Wyczyść", exact: true }).click();
      } else {
        await note.fill("");
      }
      await expectStored(page, "notes", { value: [] });
      await expect(note).toBeFocused();
    });
    await page.keyboard.type("Nowa");
    await expect(note).toHaveValue("Nowa");
  });
});

test.describe("notes view", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  // The notes view lists every note, newest first, by the player's name, its first line and its date;
  // a player in the database opens his card, one missing shows the stored name.
  test("lists the notes and opens a player's card from them", async ({ page }) => {
    await loadDatabase(page);
    await openView(page, "Notatki");
    const notes = viewRegion(page, "Notatki");
    await expect(notes.getByText(/^Nie masz jeszcze notatek/u)).toBeVisible();
    await expectNoAxeViolations(page);
    await openView(page, "Zawodnicy");

    const stored = { schemaVersion: 1, value: missing.slice(0, 1) };
    await page.evaluate(writeStored, ["notes", stored] as const);
    await page.reload();
    const card = await openBrozek(page);
    await (await addNote(card)).fill(NOTE);
    await page.keyboard.press("Escape");
    await openView(page, "Notatki");
    const items = viewRegion(page, "Notatki").getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("Paweł Brożek");
    await expect(items.nth(0).locator(".face")).toHaveCount(1);
    await expect(items.nth(0).locator("time")).toHaveText(/^zmieniona /u);
    // The note goes on below its first line, so the line ends with an ellipsis.
    await expect(items.nth(0)).toContainText("Szybki, lewa noga…");
    await expect(items.nth(0)).not.toContainText("Do obserwacji");
    await expect(items.nth(1)).toContainText("Jan Nowak");
    await expect(items.nth(1).locator(".face")).toHaveCount(1);
    await expect(items.nth(1).getByRole("button", { name: "Jan Nowak", exact: true })).toHaveCount(
      0,
    );
    await expectNoAxeViolations(page);

    const name = notes.getByRole("button", { name: "Paweł Brożek" });
    await name.click();
    const opened = playerCard(page, "Paweł Brożek");
    await expect(opened.getByRole("textbox", NOTE_FIELD)).toHaveValue(NOTE);
    await expect(items.nth(0)).toHaveClass(/item-open/u);
    await page.keyboard.press("Escape");
    await expect(opened).toBeHidden();
    await expect(name).toBeFocused();
    await expect(items.nth(0)).not.toHaveClass(/item-open/u);
    // Emptied, the note leaves the view under the card: the focus goes back into the view.
    await name.click();
    await opened.getByRole("textbox", NOTE_FIELD).fill("");
    await page.keyboard.press("Escape");
    await expect(opened).toBeHidden();
    const notesTitle = viewRegion(page, "Notatki").getByRole("heading", {
      name: "Notatki",
      level: 2,
    });
    await expect(notesTitle).toBeFocused();
  });
});

test.describe("notes view, removing", () => {
  test.use({ ...WIDE });

  // A note of a player the database lacks cannot open his card, so the view removes it, after a
  // question; the focus moves on to the next note, or to the empty view.
  test("removes a note of a player missing from the database", async ({ page }) => {
    await loadDatabase(page);
    await page.evaluate(writeStored, ["notes", { schemaVersion: 1, value: missing }] as const);
    await page.reload();
    await openView(page, "Notatki");
    const notes = viewRegion(page, "Notatki");
    const removeNowak = notes.getByRole("button", { name: "Usuń notatkę: Jan Nowak" });
    await removeNowak.click();
    await expect(notes.getByText("Usunąć notatkę: Jan Nowak?")).toBeVisible();
    await expectNoAxeViolations(page);
    await notes.getByRole("button", { name: /^Anuluj/u }).click();
    await expect(removeNowak).toBeFocused();
    await removeNowak.click();
    await notes.getByRole("button", { name: "Usuń", exact: true }).click();
    await expect(notes.getByRole("listitem")).toHaveCount(1);
    await expect(
      notes.getByRole("button", { name: "Usuń notatkę: Zawodnik nr 990002" }),
    ).toBeFocused();
    await expectStored(page, "notes", { value: [{ playerId: 990_002 }] });
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(notes.getByText(/^Nie masz jeszcze notatek/u)).toBeFocused();
    await expectStored(page, "notes", { value: [] });
  });

  // Notes kept by the list before they had a record of their own move there, none lost.
  test("moves the notes of a stored list of the earlier version", async ({ page }) => {
    await loadDatabase(page);
    await page.getByRole("searchbox", { name: "Szukaj zawodnika" }).fill("brozek");
    const id = Number(await brozekButton(page).getAttribute("data-player-id"));
    const list = {
      schemaVersion: 1,
      value: [{ playerId: id, note: NOTE, addedAt: "2026-11-05T10:00:00.000Z" }],
    };
    await page.evaluate(writeStored, ["watchlist", list] as const);
    await page.reload();
    await expectStored(page, "notes", { value: [{ playerId: id, text: NOTE }] });
    const card = await openBrozek(page);
    await expect(card.getByRole("textbox", NOTE_FIELD)).toHaveValue(NOTE);
    await expect(card.getByRole("button", { name: "Na twojej liście" })).toBeVisible();
  });
});

test.describe("notes on a phone", () => {
  test.use(PHONE);

  test("opens the notes from the tab bar and fits the note field in the card", async ({ page }) => {
    await loadDatabase(page);
    const card = await openBrozek(page);
    const note = await addNote(card);
    await note.scrollIntoViewIfNeeded();
    await expect(note).toBeInViewport();
    await note.fill(NOTE);
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
    await card.getByRole("button", { name: "Zawodnicy" }).tap();

    await page.evaluate(writeStored, ["notes", { schemaVersion: 1, value: missing }] as const);
    await page.reload();
    const button = viewButton(page, "Notatki");
    await expect(button).toBeInViewport();
    await button.tap();
    const items = viewRegion(page, "Notatki").getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("Jan Nowak");
    await expect(items.nth(1)).toContainText("Zawodnik nr 990002");
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
  });

  test("fits a long stored name and note at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    const longName = "Bardzo-Długie-Nazwisko-Zawodnika-Bez-Bazy";
    const notes = [
      {
        playerId: 990_003,
        text: "Bardzo-długie-słowo-bez-spacji-w-notatce-do-sprawdzenia",
        name: longName,
        changedAt: "2026-11-01T10:00:00.000Z",
      },
    ];
    const notesView = await openStoredView(page, "Notatki", "notes", {
      schemaVersion: 1,
      value: notes,
    });
    const row = notesView.getByRole("listitem");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(longName);
    await expect(row).toContainText("Bardzo-długie-słowo-bez-spacji");
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
  });
});
