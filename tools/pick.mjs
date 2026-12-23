// The pick window (decision 191) driven end to end: a button that opens it, a row put in, what it offers read.

/** The pick window a "+" opens (decision 191): the dialog its button names. */
export const pickWindow = (button) =>
  button
    .page()
    .getByRole('dialog')
    .filter({ has: button.page().locator('input[role="combobox"]') });
/**
 * Its window gone from the page, not only closed: a dialog just closed is hidden from its role a moment before Svelte
 * takes it away, and a label such as `Voice` still names it beside its button then.
 */
const gone = (button) =>
  button
    .page()
    .locator('dialog', { has: button.page().locator('input[role="combobox"]') })
    .waitFor({ state: 'detached', timeout: 5000 });
/** A title picked through a "+" (decision 191): the window opened, the title typed, its row put in where it goes first. */
export async function pickIn(button, title) {
  await button.click();
  const dialog = pickWindow(button);
  await dialog.getByRole('combobox').fill(title);
  await dialog
    .locator('li[role="option"]')
    .filter({ has: dialog.page().locator('.l').getByText(title, { exact: true }) })
    .first()
    .click();
  await gone(button);
}
/** A row picked by the start of its title (`Sub bass` for `Sub bass (A1)`), a word ending it: a voice by its name. */
export async function pickStarting(button, start) {
  await button.click();
  const dialog = pickWindow(button);
  await dialog.getByRole('combobox').fill(start);
  const word = new RegExp(`^${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);
  await dialog
    .locator('li[role="option"]')
    .filter({ has: dialog.page().locator('.l').getByText(word) })
    .first()
    .click();
  await gone(button);
}
/** A row picked by a pattern its title matches, the window searched for nothing: what a voice's choice once matched. */
export async function pickMatching(button, pattern) {
  await button.click();
  const dialog = pickWindow(button);
  await dialog
    .locator('li[role="option"]')
    .filter({ has: dialog.page().locator('.l').getByText(pattern) })
    .first()
    .click();
  await gone(button);
}
/** What a pick button offers: its window's rows, each its key and title, the window closed again. */
export async function rowsOf(button) {
  await button.click();
  const dialog = pickWindow(button);
  await dialog.locator('li[role="option"]').first().waitFor({ timeout: 5000 });
  const rows = await dialog
    .locator('li[role="option"]')
    .evaluateAll((all) => all.map((li) => ({ key: li.getAttribute('data-key') ?? '', title: li.querySelector('.l')?.textContent ?? '' })));
  await dialog.getByRole('combobox').press('Escape');
  await gone(button);
  return rows;
}
/** A row picked by its key (`score:scores/seed/bassline`). */
export async function pickKey(button, key) {
  await button.click();
  const dialog = pickWindow(button);
  await dialog.locator(`li[role="option"][data-key="${key}"]`).click();
  await gone(button);
}
/** What a "+" offers: its window's rows' titles, the window closed again. */
export async function offeredBy(button) {
  await button.click();
  const dialog = pickWindow(button);
  await dialog.locator('li[role="option"]').first().waitFor({ timeout: 5000 });
  const titles = await dialog.locator('li[role="option"] .l').allTextContents();
  await dialog.getByRole('combobox').press('Escape');
  await gone(button);
  return titles;
}
/** A pick button's choice by its title (decision 191 step 4), where a select's option was chosen by its label. */
export const choose = (button, title) => pickIn(button, title);
/** What a pick button says is chosen. */
export const chosenOf = async (button) => ((await button.textContent()) ?? '').trim();
