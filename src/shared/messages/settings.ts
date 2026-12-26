// The pages of Settings.
const ptBR = {
  settingsHere: "Neste computador",
  settingsBetween: "Entre computadores",
  settingsGeneral: "Geral",
  settingsScreens: "Telas",
  moreOptions: "Mais opções",
  navOn: "Ligado",
  navOnShe: "Ligada",
  navReceives: "Só recebe",
};

const en = {
  settingsHere: "On this computer",
  settingsBetween: "Between computers",
  settingsGeneral: "General",
  settingsScreens: "Screens",
  moreOptions: "More options",
  navOn: "On",
  navOnShe: "On",
  navReceives: "Receives only",
} satisfies Record<keyof typeof ptBR, string>;

export const settingsMessages = { ptBR, en };
