import assert from "node:assert/strict";

// A notebook's own screen: named as such, never read over DDC/CI, no keys and no read failure.
export async function testBuiltIn(page, shot) {
  const tiles = page.locator(".tile");
  await tiles.nth(1).waitFor();
  const panel = tiles.filter({ hasText: "Tela do notebook" });
  await panel.getByText("Tela embutida, sem DDC/CI", { exact: true }).waitFor();
  assert.equal(await panel.locator("button.key").count(), 0);
  assert.equal(await page.getByText("Falha de leitura").count(), 0);
  const inspector = page.locator(".side .inspector");
  await panel.locator(".tile-hit").click();
  await inspector.getByRole("heading", { name: "Tela do notebook" }).waitFor();
  await inspector.getByText(/não tem entradas para trocar/).waitFor();
  assert.equal(await inspector.getByRole("button", { name: /Ler diagnóstico/ }).count(), 0);
  assert.equal(await inspector.getByRole("button", { name: "Brilho e contraste" }).count(), 0);
  // The external monitor next to it keeps its keys.
  await tiles.filter({ hasNotText: "Tela do notebook" }).locator("button.key").first().waitFor();
  await shot("built-in");
  await page.locator(".tab").nth(2).click();
  await page.locator(".side").getByText("Tela embutida, sem DDC/CI", { exact: true }).waitFor();
  await shot("built-in-diagnostics");
  await page.locator(".tab").nth(0).click();
}
