// Coffee break ("Hora do Café"): the shortcut that hides everything about Keep awake, and the texts that stand in for
// the ones naming Keep awake while it is hidden (see quietMessages in locale.ts).
const ptBR = {
  coffeeTitle: "Hora do Café",
  coffeeNote:
    "Uma tecla esconde tudo do Manter acordado neste computador: o olho da barra, esta guia, a parte dele no painel rápido, no menu e na cor do ícone da bandeja, e nos perfis. O que estiver ligado continua valendo. A mesma tecla traz tudo de volta.",
  coffeeKey: "Tecla",
  coffeeChange: "Mudar a tecla",
  coffeeHide: "Esconder agora",
  coffeeNoKey: "Defina uma tecla antes de esconder: só ela traz tudo de volta.",
  shortcutCoffee: "Hora do Café",
  shortcutCoffeeHint: "Esconde e mostra tudo do Manter acordado",
  nameRequiredQuiet: "Informe um nome e escolha pelo menos uma entrada ou um nível de imagem.",
  writesScopeQuiet: "Entrada, brilho, contraste e brilho SDR só mudam por ação sua, aqui ou num computador pareado. Resolução, disposição e tela principal não são alteradas.",
  thisComputerHintQuiet:
    "É o nome que os computadores pareados veem. Use o mesmo nome nas entradas que mostram este computador, no painel de cada monitor: assim Trazer as telas sabe para qual entrada voltar.",
  trayHintQuiet: "Ele fica perto do relógio para os atalhos e a Sincronização. Para fechar de vez, use Sair no menu do ícone.",
  windowNoteQuiet:
    "O ícone perto do relógio abre o painel rápido com o brilho de todos os monitores e os perfis. O botão direito traz os perfis e Sair. Fechar a janela deixa o app aqui; para fechar de vez, use Sair.",
};
const en = {
  coffeeTitle: "Coffee break",
  coffeeNote:
    "One key hides everything about Keep awake on this computer: the eye in the bar, this page, its part of the quick panel, of the tray menu and of the tray icon's color, and of the profiles. What is on keeps working. The same key brings it all back.",
  coffeeKey: "Key",
  coffeeChange: "Change the key",
  coffeeHide: "Hide now",
  coffeeNoKey: "Set a key before hiding: only it brings everything back.",
  shortcutCoffee: "Coffee break",
  shortcutCoffeeHint: "Hides and shows everything about Keep awake",
  nameRequiredQuiet: "Enter a name and choose at least one input or picture level.",
  writesScopeQuiet: "Input, brightness, contrast and SDR brightness change only when you act, here or on a paired computer. Resolution, layout and the primary display are never changed.",
  thisComputerHintQuiet: "Paired computers see this name. Use the same name on the inputs that show this computer, in each monitor's panel: Bring screens back then knows which input to return to.",
  trayHintQuiet: "It stays by the clock for shortcuts and Sync. To close it for good, use Quit in the icon's menu.",
  windowNoteQuiet:
    "The icon by the clock opens the quick panel with every monitor's brightness and the profiles. Right click for the profiles and Quit. Closing the window leaves the app here; to close it for good, use Quit.",
} satisfies Record<keyof typeof ptBR, string>;

export const coffeeMessages = { ptBR, en };
/** While Keep awake is hidden, each of these texts gives way to the one that does not name it. */
export const quietKeys = {
  nameRequired: "nameRequiredQuiet",
  writesScope: "writesScopeQuiet",
  thisComputerHint: "thisComputerHintQuiet",
  trayHint: "trayHintQuiet",
  windowNote: "windowNoteQuiet",
} as const satisfies Record<string, keyof typeof ptBR>;
