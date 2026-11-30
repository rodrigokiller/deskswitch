// Sobre and the update key in the bottom bar.
const ptBR = {
  aboutTitle: "Sobre o DeskSwitch",
  aboutClose: "Fechar",
  aboutWhat: "Troca as entradas dos monitores e leva teclado, mouse e área de transferência entre os seus computadores.",
  aboutSystem: "Sistema",
  aboutInstalled: "instalada",
  aboutDevelopment: "desenvolvimento",
  aboutWindows: "Windows",
  aboutEngine: "Electron",
  aboutComputer: "Este computador",
  aboutData: "Pasta de dados",
  aboutCopy: "Copiar detalhes",
  aboutCopied: "Detalhes copiados",
  aboutCopyFailed: "Não foi possível copiar",
  aboutBy: "Feito por Rodrigo Sanguanini.",
  aboutLinks: "Links",
  aboutCode: "Código no GitHub",
  updateLatestShort: "Atualizado",
  updateKey: "Procurar atualização",
};

const en = {
  aboutTitle: "About DeskSwitch",
  aboutClose: "Close",
  aboutWhat: "Switches monitor inputs and takes keyboard, mouse and clipboard between your computers.",
  aboutSystem: "System",
  aboutInstalled: "installed",
  aboutDevelopment: "development",
  aboutWindows: "Windows",
  aboutEngine: "Electron",
  aboutComputer: "This computer",
  aboutData: "Data folder",
  aboutCopy: "Copy details",
  aboutCopied: "Details copied",
  aboutCopyFailed: "Could not copy",
  aboutBy: "Made by Rodrigo Sanguanini.",
  aboutLinks: "Links",
  aboutCode: "Code on GitHub",
  updateLatestShort: "Up to date",
  updateKey: "Check for updates",
} satisfies Record<keyof typeof ptBR, string>;

export const aboutMessages = { ptBR, en };
