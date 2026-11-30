// The pages of Settings.
const ptBR = {
  settingsHere: "Neste computador",
  settingsBetween: "Entre computadores",
  settingsGeneral: "Geral",
  settingsScreens: "Telas",
};

const en = {
  settingsHere: "On this computer",
  settingsBetween: "Between computers",
  settingsGeneral: "General",
  settingsScreens: "Screens",
} satisfies Record<keyof typeof ptBR, string>;

export const settingsMessages = { ptBR, en };
