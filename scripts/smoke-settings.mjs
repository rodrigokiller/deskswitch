// Settings shows one page at a time: a test opens the page it works on, by the name in the list.
export async function openSettings(page, name) {
  await page.locator(".tab").nth(3).click();
  const nav = page.locator(".settings-nav");
  await nav.getByRole("button", { name, exact: true }).click();
  await nav.locator("[aria-current=page]").getByText(name, { exact: true }).waitFor();
}
// What a page sets once waits behind More options: a test opens that row before working on what is inside it.
export async function openMore(page, section) {
  const row = page.locator(`${section} .more-row`);
  await row.waitFor();
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
}
