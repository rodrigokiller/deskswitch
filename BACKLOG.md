# Backlog

Ideias aprovadas ou guardadas pelo proprietário para depois. Um item daqui só vira trabalho quando ele pedir. Ao fazer um item, retire-o desta lista e registre a mudança nas notas de versão.

## Mapa e teclas

- **Passagem marcada no mapa.** Setas sobre a borda tracejada da tela selecionada, com o computador do outro lado. Adianta o visual do DeskSwitch Input.
- **"Lendo portas…" na primeira abertura.** Enquanto a lista de portas chega em segundo plano, mostrar que ela está sendo lida, no lugar de "Entradas não identificadas".

## Monitores

- **Tela encadeada pelo Samsung.** O Samsung funciona como dock pelo USB-C e repassa a imagem pela saída DP Out. Uma tela ligada ali segue a entrada do Samsung: trocar o Samsung leva as duas juntas. Mostrar esse vínculo no mapa e nos perfis depois do teste da cadeia (Latitude e MST, adiado pelo proprietário no Astra).
- **Duas imagens na mesma tela (PIP/PBP do Samsung).** Ideia do proprietário em 30/11/2026, para o futuro: o Samsung mostra o PC e o notebook ao mesmo tempo, e o cursor passaria de uma imagem para a outra dentro da mesma tela, com os dois ativos. Hoje uma tela leva a um computador só, e inteira. Faltaria saber: se o modo e a divisão podem ser lidos por DDC/CI (os códigos de PIP/PBP são de cada fabricante e não foram medidos neste monitor), que resolução cada computador passa a enxergar, e tratar uma região da tela, não a tela toda, como passagem. Primeiro passo, só leitura: ligar o PIP pelo menu do monitor e ver o que ele responde.

## Sistema

- **Dizer aos pareados que este computador está bloqueado.** O Windows avisa o app quando bloqueia e desbloqueia. O estado iria junto com o que os pareados já trocam, para o outro saber antes de mandar o cursor e, sem o serviço da tela de bloqueio, nem tentar. Mostrar só em Configurações (Sincronização e Teclado e mouse), não na tela dos monitores. O proprietário achou a ideia boa em 01/12/2026, sem pressa.
- **Serviço da tela de bloqueio: o que ficou de fora.** Assinar o programa do serviço (hoje o aviso do Windows mostra fornecedor desconhecido), alcançar pedidos e janelas de administrador (o proprietário escolheu só a tela de bloqueio em 01/12/2026) e enviar o Ctrl+Alt+Del a computadores que o exigem antes da senha.
- **Dizer na tela onde o teclado e o mouse estão.** Enquanto este computador envia, o cursor dele fica parado e visível, e nada diz que as teclas estão indo para o outro. Uma etiqueta pequena junto do cursor parado ("Teclado e mouse em ADA384 · Ctrl+Alt+Shift+Home volta") evitaria achar que voltou quando não voltou (relato do proprietário em 30/11/2026).
- **Não deixar o cursor entrar numa tela que mostra o outro computador.** Quem recebe ainda deixa o cursor andar por uma tela sua que, naquele momento, mostra quem envia; ali o cursor some da vista. Com as entradas com o nome certo, quem recebe sabe disso e pode devolver o controle nessa hora, no mesmo ponto.
- **DDC/CI e o driver da AMD.** Em 30/11/2026 o Windows registrou três falhas do núcleo gráfico (LiveKernelEvent 193) no desktop com Radeon RX 6900 XT, driver de 16/11/2026. Não há prova de ligação com o DeskSwitch, mas ele fala com os monitores pelo driver de vídeo, e a 0.30.3 passou a repetir a leitura do Samsung até 4 vezes. Se voltar a acontecer só com o app aberto, medir quantas leituras o app faz por minuto e espaçar.
- **Assinar o instalador.** Sem um certificado de assinatura de código, o Windows mostra o aviso do SmartScreen na instalação e nas atualizações. Opções comparadas em 29/11/2026: SignPath Foundation (grátis para código aberto com licença OSI, build pelo GitHub Actions, editor "SignPath Foundation"), Certum Open Source (barato, no seu nome, chave na nuvem) e um certificado comum. Depende da licença. Decisão do proprietário em 29/11/2026: assinar só se o notebook corporativo exigir; até lá fica como plano.
- **Arquivos pela área de transferência.** Copiar um arquivo num computador e colar no outro. Hoje uma cópia só de arquivos fica onde está e o aviso diz isso.
- **Perceber trocas de fora enquanto você usa o PC.** Hoje o Voltar ao computador só confere ao voltar. Ler as entradas de tempos em tempos também durante o uso mostraria uma troca feita pelos botões do monitor ou um cabo solto na hora.

## Ideias dos projetos estudados (01/12/2026)

Do SimpleKVM (MIT), do Deskflow (GPL-2), do DeskHop (GPL-3), do 2c1u (sem licença), do Pico-PIO-USB e do TinyUSB (MIT). Só as ideias; nenhum código foi copiado.

- **Periféricos por provedores: o que falta.** A 0.39.0 trouxe os três caminhos lado a lado (Rede, Switch USB só seguido e DeskHop só detectado). Falta o caminho do DeskHop de verdade, e os perfis e o Voltar ao computador perguntarem a um provedor comum onde o teclado e o mouse estão. O desenho por capacidades (encaminhar, comutação física, perceber, responder o lado, selecionar, travar) foi aprovado em 01/12/2026 e está na [arquitetura](docs/hardware-arquitetura.pt-BR.md). A implementação é uma etapa à parte, ainda não autorizada.
- **DeskHop com o programa adaptado.** Decidido em 01/12/2026: é o padrão do hardware, numa versão nossa do programa da placa (GPL-3, publicada à parte), e o DeskSwitch continua servindo ao DeskHop original, só deduzindo o lado. Começa quando as placas chegarem. A ideia: manter a interface própria da placa ligada no uso normal, para o DeskSwitch ler o lado ativo, ser avisado da troca e mandar trocar. Com o programa original só dá para deduzir o lado pelo movimento. Limites: dois computadores; uma placa que religa volta para o lado A; o mouse absoluto com várias telas no Windows é experimental. O estudo de 01/12/2026 achou um projeto que já fez um canal assim na mesma placa (deskhopplus, GPL-3), o que prova que dá, e recomenda deixar a disposição das telas no aplicativo.
- **Teclado e mouse sem depender da rede (objetivo de longo prazo, dito pelo proprietário em 01/12/2026).** Na primeira versão da placa o encaminhamento já não usa a rede, mas o lugar exato do cursor, a área de transferência e os estados entre computadores continuam pela Sincronização. Levar isso pela placa, item por item, cada um como opção própria e desligada: primeiro o lugar do cursor, depois os estados, por último a área de transferência (o DeskHopPlus faz pela mesma interface USB; é o item que mais pesa na regra de não criar uma ponte de dados entre os computadores, e só entra com desenho e revisão de segurança próprios). Quadro do que fica limitado sem rede na [arquitetura](docs/hardware-arquitetura.pt-BR.md).
- **Ideias do display-switch (MIT).** Preferir agir quando o aparelho chega a agir quando sai (um monitor dormindo pode voltar sozinho para a entrada anterior), acordar as telas antes de pedir a troca, e tentar a listagem de novo depois de 3 segundos quando nenhum monitor aparece.
- **Placa própria (DeskSwitch Hardware).** Só se a do DeskHop não bastar. Dois RP2040 com isolador, como a do DeskHop; peças perto de 10 euros. Motivos que justificariam: USB-C, botão e luzes do lado ativo, três computadores, proteção melhor nas portas.
- **Programa de placa próprio.** Possível com Pico-PIO-USB e TinyUSB, mas é refazer o que o DeskHop já resolveu (teclados e mouses de marcas diferentes, teclas de mídia, a ligação entre as placas): meses de trabalho de compatibilidade. Só se o DeskHop for abandonado.
- **Troca com confirmação fraca.** Aceitar a troca quando o destino está na última lista conhecida, mesmo sem uma leitura atual boa, dizendo que não foi confirmada. Muda uma regra do produto.
- **Lista padrão e segunda tentativa.** Oferecer a lista padrão de entradas quando o monitor responde à entrada mas não anuncia lista (hoje o caminho é definir as entradas à mão), e tentar a escrita uma segunda vez quando ela falha logo depois de uma leitura. A leitura tolerante e a pausa antes da escrita entraram na 0.39.0.
- **Monitores LG.** Muitos LG só trocam por um comando próprio (0xF4), que precisa falar direto com a placa de vídeo (NVIDIA e AMD). Grande, e precisa de um LG para testar.
- **Opções de passagem.** Esperar um instante na borda, exigir dois toques, cantos que não passam e uma tecla que prende o cursor no computador atual.
- **Modo de jogo.** Movimento relativo enquanto o cursor está preso num computador.
- **Esconder o cursor parado** no computador que envia.
- **Ctrl+Alt+Del no outro computador** pelo serviço da tela de bloqueio.
- **Acordar a tela do outro** quando o cursor chega.
- **Linux e Mac.** Guardado pelo proprietário em 01/12/2026. O DeskSwitch fala com os monitores, o teclado e o mouse por funções do Windows; cada sistema precisa de uma camada própria. Começar pelo Linux, só com os monitores. No Mac, a atualização automática exige assinatura paga.
- **Windows ARM nativo.** O instalador atual (x64) roda no Windows 11 ARM por emulação: o proprietário testou num notebook ARM em 01/12/2026. Uma versão nativa só se a emulada der problema.
- **Idioma no instalador.** O app abre no idioma do Windows e deixa trocar em Configurações; o instalador perguntar o idioma ficou para depois, sem pressa.
