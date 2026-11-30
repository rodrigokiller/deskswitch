// Settings shows one page at a time: a test opens the page it works on, by the name in the list.
export async function openSettings(page, name) {
  await page.locator(".tab").nth(3).click();
  const nav = page.locator(".settings-nav");
  await nav.getByRole("button", { name, exact: true }).click();
  await nav.locator("[aria-current=page]").getByText(name, { exact: true }).waitFor();
}
