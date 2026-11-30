// A notebook's own screen: no inputs and no DDC/CI, by design.
const ptBR = {
  builtInName: "Tela do notebook",
  builtInNoDdc: "Tela embutida, sem DDC/CI",
  builtInHint: "A tela do próprio notebook não tem entradas para trocar nem responde ao DDC/CI. O brilho dela fica com o Windows.",
};

const en = {
  builtInName: "Built-in display",
  builtInNoDdc: "Built-in screen, no DDC/CI",
  builtInHint: "The notebook's own screen has no inputs to switch and does not answer DDC/CI. Windows keeps its brightness.",
} satisfies Record<keyof typeof ptBR, string>;

export const builtInMessages = { ptBR, en };
