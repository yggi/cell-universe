// The current setup kept as a setup of its own (cell-universe's setups as a table, the current one first): its page
// `#/setups/now` opened and kept from its head's Keep as a setup…, under a title given in the dialog; the setup's page
// then open. Shared by the end-to-end runs that start from what is plugged in.

/** Keeps what is plugged in now as a setup titled `title`, and waits for its page, `setups/<slug>`. */
export async function keepNow(page, port, title, slug = title.toLowerCase()) {
  await page.goto(`http://localhost:${port}/#/setups/now`);
  const keep = page.getByRole('button', { name: /^Keep as a setup/ }).first();
  await keep.waitFor({ timeout: 10000 });
  await keep.click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Keep it as a page of its own' });
  await dialog.getByRole('textbox').fill(title);
  await dialog.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.waitForURL(new RegExp(`#/setups/setups/${slug}`), { timeout: 10000 });
}
