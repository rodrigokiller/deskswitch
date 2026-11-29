// Global shortcuts: the settings section, the recorder and the window behavior next to them.
const ptBR = {
  shortcutsSection: "Atalhos",
  shortcutQuick: "Abrir o painel rápido",
  shortcutOpen: "Abrir o DeskSwitch",
  shortcutAwake: "Ligar e desligar o Manter acordado",
  shortcutHome: "Trazer as telas para este computador",
  shortcutProfiles: "Perfis",
  shortcutNone: "Sem atalho",
  shortcutRecord: "Aperte a combinação…",
  shortcutRecordTitle: "Gravar atalho",
  shortcutClear: "Remover atalho",
  shortcutRefused: "O Windows recusou: outro app já usa essa combinação.",
  shortcutTaken: "Já é o atalho de {name}.",
  shortcutSaveError: "Não foi possível salvar o atalho.",
  shortcutNote:
    "Valem em qualquer lugar do Windows enquanto o DeskSwitch estiver aberto, mesmo na bandeja. Clique no campo e aperte a combinação: Ctrl, Alt ou Win com outra tecla (F13 a F24 podem ir sozinhas). Esc cancela; Backspace remove.",
  shortcutNoProfiles: "Crie um perfil para dar um atalho a ele.",
  minimizeAction: "Ao minimizar",
  minimizeTaskbar: "Barra de tarefas",
  minimizeTray: "Ir para a bandeja",
};
const en = {
  shortcutsSection: "Shortcuts",
  shortcutQuick: "Open the quick panel",
  shortcutOpen: "Open DeskSwitch",
  shortcutAwake: "Turn Keep awake on and off",
  shortcutHome: "Bring the screens to this computer",
  shortcutProfiles: "Profiles",
  shortcutNone: "No shortcut",
  shortcutRecord: "Press the keys…",
  shortcutRecordTitle: "Record shortcut",
  shortcutClear: "Remove shortcut",
  shortcutRefused: "Windows refused it: another app already uses it.",
  shortcutTaken: "Already the shortcut for {name}.",
  shortcutSaveError: "Could not save the shortcut.",
  shortcutNote:
    "They work anywhere in Windows while DeskSwitch is open, even in the tray. Click the field and press the keys: Ctrl, Alt or Win with another key (F13 to F24 may stand alone). Esc cancels; Backspace removes.",
  shortcutNoProfiles: "Create a profile to give it a shortcut.",
  minimizeAction: "When minimized",
  minimizeTaskbar: "Taskbar",
  minimizeTray: "Go to the tray",
} satisfies Record<keyof typeof ptBR, string>;

export const shortcutMessages = { ptBR, en };
