# DeskSwitch

**One desk, several computers.** DeskSwitch is a Windows app that shows which computer each of your monitors is listening to and switches monitor inputs over DDC/CI: by a click, a profile, a shortcut or a schedule. Paired computers on the same local network can also share a keyboard and mouse, the clipboard and a Keep awake setting.

[Leia em português](README.pt-BR.md) · [Download](https://github.com/rodrigokiller/deskswitch/releases/latest) · [Release notes](CHANGELOG.md)

![The main window: a map of four monitors with the input each one reports, and the panel of the selected monitor](docs/images/monitors.en.png)

## What it does

- **Monitor map.** Your screens as Windows arranges them, each with the input it reports and its input keys inside. A state is always told apart: confirmed by the monitor, last known, or unknown.
- **Input switching.** One click sends the request over DDC/CI and reads the monitor again to confirm it. A command that was sent is never shown as a confirmed state.
- **Picture.** Brightness and contrast over DDC/CI, and the Windows SDR brightness on HDR screens, for one monitor or for all of them together.
- **Profiles.** Inputs and picture levels for several monitors at once, applied by a click, a global shortcut or at set hours. Profiles can be copied from a paired computer.
- **Quick panel.** A panel by the clock with every monitor's inputs and brightness, the profiles and Keep awake, without opening the window.
- **Whose screen it is.** Say which computer is on a screen with one click on its name ("Desktop" on DisplayPort, "Notebook" on USB-C) and the map names computers instead of ports.
- **Coming back.** When a monitor changed input by itself while you were away, DeskSwitch tells you and can bring the screens back.

Between computers, all optional and off until you turn them on:

- **Sync.** Pair DeskSwitch on two or more computers with a six-digit code. They show each other's monitors and can switch an input for one another. Local network only, over encrypted sessions.
- **Keyboard and mouse.** Use one computer's keyboard and mouse on another: the cursor crosses at the edge of a screen that currently shows the other computer. An optional Windows service lets it reach the lock screen.
- **USB switch.** With a plain button USB switch, DeskSwitch notices the keyboard arriving at this computer or leaving it and applies a profile, so the screens follow the switch, and says so by the clock. It also tells whether a [DeskHop](https://github.com/hrvach/deskhop) board is plugged in.
- **Clipboard.** Copy on one computer and paste on the other: text, formatted text and images. Copies marked as private, such as passwords from a password manager, never leave the computer.
- **Keep awake.** Hold this computer, or every paired one, awake for a while, until a time of day or at set hours.

The interface comes in English and Brazilian Portuguese, in light and dark themes.

![A profile in the editor: an input and picture levels for each monitor](docs/images/profile.en.png)

## Principles

- Opening the app only reads. Inputs, brightness and contrast change only when you act, here or on a paired computer.
- Resolution, layout and the primary display are never changed.
- Input keys come from the list the monitor itself advertises; manual ones are marked as unconfirmed. When a monitor contradicts its own list, switching through the app is turned off for it instead of guessed.
- No account and no telemetry. The app goes online only to check GitHub for updates.

## Requirements and compatibility

- Windows 11, x64. It also runs on Windows 11 on ARM through emulation.
- Monitors with DDC/CI turned on in their own menu, connected by DisplayPort, HDMI or USB-C. A notebook's built-in screen has no DDC/CI: it appears on the map without input keys.
- It is used every day with an ASUS TUF Gaming VG279QM, a Samsung S27A600U (LS27A600U) and an Iiyama G2730HSU. Other monitors should work when they advertise their inputs correctly, but they have not been tested.
- A monitor that advertises a wrong list, a short one or none can have its inputs declared by you: the pencil of **Switch input** takes each code from a reading of the monitor, or typed, and gives it a name. The Samsung above is such a monitor: the unit that was tested comes with its three bench-proven inputs already filled in.
- Some monitors, several LG models among them, only change input through a vendor-specific command. Those are not supported yet.

## Install

1. Download `DeskSwitch-Setup-<version>.exe` from the [latest release](https://github.com/rodrigokiller/deskswitch/releases/latest).
2. Run it. It installs for the current user, without administrator rights. The installer is not code-signed yet, so Windows SmartScreen warns on the first run.
3. DeskSwitch keeps itself up to date: it checks GitHub Releases shortly after opening and every four hours, prepares the new version in the background and swaps it in when the app restarts.

Profiles, names and settings live in `%APPDATA%\DeskSwitch`.

## Using it

1. The first time, a guide shows what was found: the monitors that answer, with their inputs, and the ones that did not, with what to do. It stays in **About → First use**.
2. **Monitors** opens with the map. Pick a screen on the map or by its number; the side panel shows what it reports. Click an input key, on the screen or in the panel, to switch.
3. In **Whose screen it is**, click the name of the computer the screen shows now; the pencil there names every input at once. Use the pencil beside the monitor's name to give the screen a name of your own.
4. The sliders icon in the panel opens **Picture**: brightness, contrast and SDR brightness.
5. In **Profiles**, create a profile and choose, for each monitor, the input and the picture levels it sets. Give it a shortcut or set hours if you like. **Import** copies profiles from a paired computer.
6. The icon by the clock opens the quick panel. A right click on it lists the profiles.
7. In **Settings → Sync**, turn Sync on on both computers, click **Pair** and confirm the same six digits on both screens.
8. With the computers paired, turn on **Keyboard and mouse** and **Clipboard** in Settings, choosing on each computer whether it sends, receives or both. `Ctrl+Alt+Shift+Home` ends a keyboard and mouse session from either computer and brings the screens to the one where you press it.

A step by step guide to every part of the app is in [docs/guia.pt-BR.md](docs/guia.pt-BR.md), in Portuguese.

## How it works

- Electron with electron-vite, React and strict TypeScript. The renderer is sandboxed, with context isolation, and reaches the main process only through one typed `api` object.
- Windows APIs are called with [koffi](https://koffi.dev/) from worker threads, so the window never waits for a monitor. Inputs, brightness and contrast go through the physical monitor API (VCP codes 0x60, 0x10 and 0x12); the layout and each connection's EDID come from the display configuration API.
- A monitor is identified by its EDID (manufacturer and serial number), so two computers agree that they see the same screen whatever cable each one uses.
- Sync finds other computers by UDP broadcast and keeps one TCP session per paired computer, with X25519 key agreement and AES-256-GCM.
- Keyboard and mouse use low-level hooks on the computer that sends and `SendInput` on the one that receives. The optional lock screen service is a small C# program in [service/](service/) that runs as LocalSystem and plays input only while the lock screen is showing.
- Rules that need neither Electron nor the DOM live in `src/shared`, with their tests beside them.

Product rules are in [PRODUCT.md](PRODUCT.md) and the visual language in [DESIGN.md](DESIGN.md), both in Portuguese. A feasibility study for a keyboard and mouse hardware is in [docs/hardware.pt-BR.md](docs/hardware.pt-BR.md), and the architecture and protocol decided from it in [docs/hardware-arquitetura.pt-BR.md](docs/hardware-arquitetura.pt-BR.md), also in Portuguese. None of it is built yet.

## Build from source

On Windows, with Node.js 22.12 or newer:

```
npm ci
npm run dev          # development, with reload
npm run build        # compile
npm start            # open the compiled app
npm run typecheck
npm test             # the rules, with tsx --test
npm run smoke        # the compiled app against simulated monitors, light and dark
npm run smoke:sync   # two instances paired over loopback
npm run dist         # per-user installer in release/
```

The simulated scenarios run on an isolated profile and never touch real monitors or your settings. `npm run service` compiles the lock screen service with the C# compiler that ships with Windows. `node scripts/docs-shots.mjs` makes the pictures of this page again. If your terminal sets `ELECTRON_RUN_AS_NODE`, remove it before starting the app through npm.

## Acknowledgements

Ideas, not code, were learned from [SimpleKVM](https://github.com/fiddyschmitt/SimpleKVM), [Deskflow](https://github.com/deskflow/deskflow) and [DeskHop](https://github.com/hrvach/deskhop).

## License

[MIT](LICENSE). Use it in your own projects.
