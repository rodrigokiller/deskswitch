# AGENTS.md

## Autoridade e documentação

- [PRODUCT.md](./PRODUCT.md) é a fonte de verdade do produto. [DESIGN.md](./DESIGN.md) é a fonte de verdade da identidade visual e das interações. Este arquivo estabelece as regras permanentes de desenvolvimento.
- Stack, regras de produto, identidade visual e publicação são decisões do proprietário. Antes de alterar uma decisão aprovada, apresente a proposta e aguarde autorização. Decisões expressamente delegadas não exigem consulta.
- Não crie documentos de planejamento ou análise sem solicitação. Uma regra sobre uma funcionalidade futura não autoriza implementá-la na etapa atual.

## Pendências do proprietário

- Consulte e mantenha [PENDENCIAS.md](./PENDENCIAS.md). Registre cada aprovação, resposta, teste ou ação que ainda depende do proprietário. Em cada resposta final, inclua o link da lista completa e destaque até três pendências abertas em ordem de prioridade. Se houver menos, apresente as existentes.
- Quando a resposta, aprovação, teste ou ação do proprietário resolver o pedido, mova o item para as concluídas com a data e o resultado. O silêncio não conclui um item. Se o proprietário pedir um ajuste, o trabalho volta para o agente; só peça nova revisão quando houver algo novo para avaliar.
- Termine cada resposta final com três sugestões concretas de melhorias ou funcionalidades, separadas das pendências. São opções para o proprietário.

## Stack e fronteiras

- Use Electron com electron-vite, React e TypeScript estrito. Separe `src/main`, `src/preload`, `src/renderer` e `src/shared`. Regras puras ficam em `src/shared`, sem Electron ou DOM.
- Mantenha `contextIsolation` e sandbox habilitados e `nodeIntegration` desabilitado no renderer. Exponha pelo contextBridge apenas um objeto `api` tipado, com métodos específicos e canais `dominio:acao`. Não exponha o `ipcRenderer`, o evento IPC ou um método que aceite canais arbitrários.
- Se a recarga em desenvolvimento exigir exceções à CSP, restrinja-as ao desenvolvimento. O aplicativo compilado deve abrir o renderer local sem depender do servidor de desenvolvimento.
- Use koffi para as APIs nativas do Windows. Mantenha DLLs e handles fora do preload e do renderer. Execute chamadas lentas fora da interface e do ciclo de eventos do main. Se usar workers, declare suas entradas no build. Libere os handles adquiridos inclusive nos caminhos de erro.
- Use CSS puro com variáveis, sem Tailwind, CSS em JS ou bibliotecas de componentes. A distribuição futura usa electron-builder, NSIS por usuário e electron-updater.

## Ciclo de vida e dados

- Crie janelas após `app.whenReady()`. Assinaturas da API devem devolver uma função que remova o listener daquela assinatura, sem remover os de outros consumidores.
- Quem cria um worker, timer, item de bandeja ou registro de atalho responde por liberá-lo. Cubra a saída explícita e a saída para atualização, não apenas o fechamento da janela. A limpeza deve tolerar chamadas repetidas.
- Quando houver preferências persistentes, use o `userData` da instância. Para arquivos de preferências, grave primeiro em arquivo temporário no mesmo diretório e depois substitua o anterior. Não sobrescreva dados existentes com valores iniciais durante uma saída antes de terminar a leitura.

## Código

- Mantenha arquivos pequenos e organizados por responsabilidade. Evite abstrações desnecessárias e dependências sem justificativa.
- Coloque os testes ao lado das regras e execute-os com `tsx --test`. Configure o Prettier com `printWidth: 200`.
- Escreva comentários em inglês para explicar motivos ou observações, não o óbvio. Use mensagens de commit curtas em inglês.

## Produto e interface

- Mostre o estado atual antes dos controles. Diferencie estado confirmado, último estado conhecido e estado desconhecido. Não oculte falhas de comunicação nem apresente um comando enviado como estado confirmado.
- Não altere hardware automaticamente por padrão. Preserve a responsividade durante operações DDC/CI.
- Ofereça temas claro e escuro desde o início e interface em português do Brasil e inglês. Mantenha chaves de tradução únicas e equivalentes nos dois idiomas; verifique isso por tipos ou testes.
- Use ícones SVG próprios. Não use emojis, travessões, gradientes decorativos ou cartões genéricos.
- Não use `alert()`, `confirm()` ou `prompt()`. Um modal só fecha pelo fundo quando o clique começa e termina no fundo. Mudanças relevantes de layout exigem aprovação visual prévia.

## Validação

- Antes de declarar uma implementação pronta, execute o aplicativo, o typecheck e os testes. Informe o que foi e o que não foi testado. Não declare compatibilidade com hardware sem teste real.
- Para testes que iniciem o Electron, configure uma pasta `userData` isolada antes de abrir janelas ou ler preferências. Capture telas nos temas claro e escuro com dados de teste. Nunca altere configurações reais do usuário ou dos monitores durante testes automatizados.
- Encerre os processos que você iniciou, inclusive em caso de falha. Nunca encerre outros aplicativos ou processos do usuário.
- Na etapa de distribuição, valide o aplicativo instalado sem acesso à árvore de desenvolvimento: preload, workers, módulo nativo e recursos necessários devem carregar a partir do pacote. Separe empacotamento local de publicação.

## Versões e publicação

- A versão inicial de desenvolvimento é `0.1.0`. Versões funcionais seguem `0.N.0`; correções seguem `0.N.1`, `0.N.2` e assim por diante.
- Escreva notas de versão curtas em português e inglês sobre mudanças perceptíveis pelo usuário.
- Nunca publique, gere releases, faça push ou envie arquivos para fora sem autorização explícita na conversa atual.

## Referências técnicas

- Consulte as [diretrizes Electron compartilhadas](../ELECTRON_GUIDELINES.md) como referência subordinada. Em caso de divergência, prevalecem as decisões aprovadas deste projeto.

- DiskPlot, Yggdex Overlay, Rooc Tool, SIG_2 e LoM Studio são referências de organização e método. Consulte código e histórico local somente em leitura. Não execute esses aplicativos, não instale dependências neles e não copie código, componentes, identidade visual ou regras de produto.
