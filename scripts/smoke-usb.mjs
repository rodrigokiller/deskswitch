import assert from "node:assert/strict";
import { openSettings } from "./smoke-settings.mjs";

// Asks the page until the answer is true. waitForFunction would take a returned Promise as true at once.
async function until(page, question, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await page.evaluate(question)) return;
    await page.waitForTimeout(200);
  }
  throw new Error(`Timed out waiting for: ${question}`);
}

// Following a button USB switch. The stand-in has a keyboard that leaves and comes back every five seconds, as with the
// button being pressed (DESKSWITCH_TEST_USB=play); nothing of this computer's real USB is listed. The keyboard is
// picked from the list, a profile is set for each way, and each is applied when the keyboard leaves and arrives.
export async function testUsbFollow(page, capture) {
  const pt = (await page.evaluate(() => document.documentElement.lang)).startsWith("pt");
  const openUsb = async () => {
    await openSettings(page, pt ? "Teclado e mouse" : "Keyboard and mouse");
    await page.locator(".ways .way").nth(1).click();
    await page.locator(".usb-settings").waitFor();
  };
  await page.evaluate(async () => {
    // The suite's themes share one data folder: whatever an earlier run chose is put back to nothing.
    await window.api.setUsb({ enabled: false, device: null, arrive: null, leave: null });
    const wide = { path: "fixture:top", name: "Wide 25" };
    await window.api.saveProfile({ id: "usb-here", name: "USB aqui", targets: [{ ...wide, input: 16 }] });
    await window.api.saveProfile({ id: "usb-away", name: "USB fora", targets: [{ ...wide, input: 17 }] });
  });
  await openSettings(page, pt ? "Teclado e mouse" : "Keyboard and mouse");
  const ways = page.locator(".ways .way");
  assert.equal(await ways.count(), 3);
  assert.equal(await ways.nth(0).getAttribute("aria-pressed"), "true");
  await page.locator(".input-settings").waitFor();
  // No board on the stand-in's USB: the DeskHop way is hatched and says so.
  await ways
    .nth(2)
    .getByText(/^(Nenhuma placa encontrada|No board found)$/)
    .waitFor();
  assert.equal(await ways.nth(2).getAttribute("data-absent"), "true");
  await ways.nth(2).click();
  await page
    .locator(".usb-settings")
    .getByText(/Nenhuma placa DeskHop responde|No DeskHop board answers/)
    .waitFor();
  await ways.nth(1).click();
  const usb = page.locator(".usb-settings");
  await usb
    .getByText(/^(Sem aparelho escolhido|No device chosen)$/)
    .first()
    .waitFor();
  assert.equal(await page.locator(".input-settings").count(), 0);
  // Asking to follow with no device opens the list; the keyboard is picked there and following starts with it.
  const follow = usb.getByRole("group", { name: /^(Seguir o switch USB|Follow the USB switch)$/ });
  await follow.getByRole("button", { name: /^(Sim|Yes)$/ }).click();
  const chooser = usb.locator(".usb-chooser");
  await chooser.locator(".usb-device").filter({ hasText: "Mouse de teste" }).waitFor();
  assert.equal((await page.evaluate(() => window.api.getUsb())).settings.enabled, false);
  // Left open while the keyboard leaves or comes back, the list marks the device that changed.
  await chooser.locator(".usb-device[data-changed]").filter({ hasText: "Teclado de teste" }).waitFor({ timeout: 15000 });
  assert.equal(await chooser.locator(".usb-device[data-changed]").count(), 1);
  await chooser.locator(".usb-device").filter({ hasText: "Teclado de teste" }).click();
  await chooser.waitFor({ state: "detached" });
  await until(page, () => window.api.getUsb().then((view) => view.settings.enabled && view.settings.device?.key === "VID_1A2B&PID_0001"));
  await usb.getByText("VID 1A2B · PID 0001", { exact: true }).waitFor();
  await ways
    .nth(1)
    .getByText(/^(Seguindo|Following)$/)
    .waitFor();
  // The tab of the page tells the USB switch is followed beside the network way.
  assert.match(await page.locator(".settings-nav [aria-current=page]").getAttribute("aria-description"), / · USB$/);
  await usb.getByRole("combobox", { name: /^(Quando chegar a este computador|When it arrives at this computer)$/ }).selectOption({ label: "USB aqui" });
  await usb.getByRole("combobox", { name: /^(Quando sair deste computador|When it leaves this computer)$/ }).selectOption({ label: "USB fora" });

  // The keyboard leaves for good: the profile for that is applied as a click would be, and the window shows how it
  // went on the map. And comes back: the other one.
  const wide = () => window.api.getKnownDisplays().then((list) => list.find((item) => item.target.id === "fixture:top").input);
  await until(page, () => window.api.getUsb().then((view) => view.last?.way === "left" && view.last.profile === "USB fora" && view.last.ran));
  await until(page, `(${wide})().then((input) => input === 17)`);
  await until(page, () => window.api.getUsb().then((view) => view.last?.way === "arrived" && view.last.profile === "USB aqui" && view.last.ran));
  await until(page, `(${wide})().then((input) => input === 16)`);
  // Nobody asked just now: the window stays on this page, and the bottom bar says how the profile ended.
  await page
    .locator(".tab[aria-current=page]")
    .getByText(/^(Configurações|Settings)$/)
    .waitFor();
  await usb.waitFor();
  const said = page.locator(".status-left .status-key");
  await said.getByText(/^(Perfil|Profile) USB (aqui|fora) (aplicado|applied)$/).waitFor();
  assert.equal(await said.locator('.state[data-state="confirmed"]').count(), 1);
  await capture("profile-own");

  // With no profile to apply the switch only moves keyboard and mouse: the page tells where they are and what the last
  // press did. The stand-in keeps pressing, so either side may be showing.
  await page.evaluate(() => window.api.setUsb({ arrive: null, leave: null }));
  await page.waitForTimeout(1500);
  // A click on what the bar says leads to the result on the Monitors page.
  await said.click();
  await page
    .locator(".tab[aria-current=page]")
    .getByText(/^(Monitores|Monitors)$/)
    .waitFor();
  await page
    .locator(".results")
    .getByText(/^USB (aqui|fora)$/)
    .first()
    .waitFor();
  assert.equal(await said.count(), 0);
  await openUsb();
  await usb.getByText(/^(Teclado e mouse (neste|em outro) computador|Keyboard and mouse on (this|another) computer), (desde|since) \d\d:\d\d/).waitFor();
  await usb.getByText(/^(Saiu às|Left at|Chegou às|Arrived at) \d\d:\d\d/).waitFor();
  await capture("usb-follow");

  // Turned off, nothing is looked at; what was chosen stays for the next time.
  await follow.getByRole("button", { name: /^(Não|No)$/ }).click();
  await ways
    .nth(1)
    .getByText(/^(Desligado|Off)$/)
    .waitFor();
  const off = await page.evaluate(() => window.api.getUsb());
  assert.equal(off.present, null);
  assert.equal(off.settings.device.key, "VID_1A2B&PID_0001");
  // A profile that is gone is told as such in the choice it was in.
  await page.evaluate(() => window.api.setUsb({ arrive: "usb-here" }));
  await page.evaluate(() => Promise.all(["usb-here", "usb-away"].map((id) => window.api.removeProfile(id))));
  await usb
    .locator("select")
    .first()
    .locator("option:checked")
    .getByText(/^(Perfil removido|Profile removed)$/)
    .waitFor({ state: "attached" });
  await page.evaluate(() => window.api.setUsb({ arrive: null, leave: null }));
}
