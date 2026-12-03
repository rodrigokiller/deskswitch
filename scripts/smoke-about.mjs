import assert from "node:assert/strict";

// Sobre and the update key in the bottom bar. The scripted updater (DESKSWITCH_TEST_UPDATE=play) finds nothing on the
// first check and a newer version on the next; nothing is fetched or installed, and no link opens the browser.
export async function testAbout(page, shot) {
  const end = page.locator(".status-end");
  await end.getByRole("button", { name: "Procurar atualização", exact: true }).click();
  await end.getByText("Atualizado", { exact: true }).waitFor();
  await shot("status-latest", page.locator(".status"));
  await end.locator(".status-key").click();
  // Download, then unpacking beside the app, then ready: the bottom bar says each.
  await end.getByText(/^Preparando 0\.\d+\.0 · 60%$/).waitFor();
  await shot("status-preparing", page.locator(".status"));
  await end.getByText(/^0\.\d+\.0 pronta para instalar$/).waitFor();
  await shot("status-ready", page.locator(".status"));

  const open = () => end.locator(".status-link").click();
  const about = page.locator("dialog.about-window");
  await open();
  await about.getByText(/^0\.\d+\.0 pronta para instalar$/).waitFor();
  await about.getByRole("button", { name: "Reiniciar e atualizar", exact: true }).waitFor();
  await about.getByText(/abre de novo em poucos segundos/).waitFor();
  await about
    .locator(".about-name .num")
    .getByText(/^Versão [\d.]+ · (instalada|desenvolvimento)$/)
    .waitFor();
  assert.ok(await page.evaluate(() => !!document.activeElement?.closest("dialog.about-window")));
  // The license and where the ideas came from, with the license one click away.
  await about.getByText("Código aberto sob a licença MIT", { exact: false }).waitFor();
  await about.getByText("SimpleKVM", { exact: false }).waitFor();
  // The diagnostic key and what it leaves out; it is never pressed here, the clipboard is the owner's.
  await about.getByRole("button", { name: "Copiar diagnóstico", exact: true }).waitFor();
  await about.getByText("Fica de fora a pasta de dados, os endereços de rede e as chaves.", { exact: false }).waitFor();
  await about.getByRole("button", { name: "Ver a licença" }).click();
  await shot("about");
  await page.evaluate(() => window.api.openAboutLink("site"));
  await page.evaluate(() => window.api.openAboutLink("license"));
  await assert.rejects(page.evaluate(() => window.api.openAboutLink("https://example.com")));

  await page.keyboard.press("Escape");
  await about.waitFor({ state: "detached" });
  // A press that starts on the sheet and ends on the backdrop keeps Sobre open; a click on the backdrop closes it.
  await open();
  const box = await about.boundingBox();
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(6, 6);
  await page.mouse.up();
  await page.waitForTimeout(150);
  assert.equal(await about.count(), 1);
  await page.mouse.click(6, 6);
  await about.waitFor({ state: "detached" });
  // Restart and update answers at once; the scripted updater stays open instead of installing.
  await open();
  await about.getByRole("button", { name: "Reiniciar e atualizar", exact: true }).click();
  await about.getByText(/^Fechando para instalar a versão 0\.\d+\.0\. O DeskSwitch abre sozinho quando terminar\.$/).waitFor();
  await end.getByText(/^Instalando 0\.\d+\.0$/).waitFor();
  assert.equal(await about.getByRole("button", { name: "Reiniciar e atualizar", exact: true }).count(), 0);
  await shot("about-installing");
  await page.keyboard.press("Escape");
  await about.waitFor({ state: "detached" });
  // The title bar has its own key for it.
  await page.locator(".bar-tools").getByRole("button", { name: "Sobre o DeskSwitch", exact: true }).click();
  await about.waitFor();
  await about.getByRole("button", { name: "Fechar", exact: true }).click();
  await about.waitFor({ state: "detached" });
}
