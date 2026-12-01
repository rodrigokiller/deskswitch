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
- **DeskSwitch USB.** O proprietário vai comprar um switch USB comandado por programa (01/12/2026). Com o modelo em mãos: descobrir como ele é comandado (HID, serial ou protocolo do fabricante), ler o estado sem escrever, e só então ligar a troca dos periféricos aos perfis.
- **Dizer na tela onde o teclado e o mouse estão.** Enquanto este computador envia, o cursor dele fica parado e visível, e nada diz que as teclas estão indo para o outro. Uma etiqueta pequena junto do cursor parado ("Teclado e mouse em ADA384 · Ctrl+Alt+Shift+Home volta") evitaria achar que voltou quando não voltou (relato do proprietário em 30/11/2026).
- **Não deixar o cursor entrar numa tela que mostra o outro computador.** Quem recebe ainda deixa o cursor andar por uma tela sua que, naquele momento, mostra quem envia; ali o cursor some da vista. Com as entradas com o nome certo, quem recebe sabe disso e pode devolver o controle nessa hora, no mesmo ponto.
- **DDC/CI e o driver da AMD.** Em 30/11/2026 o Windows registrou três falhas do núcleo gráfico (LiveKernelEvent 193) no desktop com Radeon RX 6900 XT, driver de 16/11/2026. Não há prova de ligação com o DeskSwitch, mas ele fala com os monitores pelo driver de vídeo, e a 0.30.3 passou a repetir a leitura do Samsung até 4 vezes. Se voltar a acontecer só com o app aberto, medir quantas leituras o app faz por minuto e espaçar.
- **Assinar o instalador.** Sem um certificado de assinatura de código, o Windows mostra o aviso do SmartScreen na instalação e nas atualizações. Opções comparadas em 29/11/2026: SignPath Foundation (grátis para código aberto com licença OSI, build pelo GitHub Actions, editor "SignPath Foundation"), Certum Open Source (barato, no seu nome, chave na nuvem) e um certificado comum. Depende da licença. Decisão do proprietário em 29/11/2026: assinar só se o notebook corporativo exigir; até lá fica como plano.
- **Arquivos pela área de transferência.** Copiar um arquivo num computador e colar no outro. Hoje uma cópia só de arquivos fica onde está e o aviso diz isso.
- **Perceber trocas de fora enquanto você usa o PC.** Hoje o Voltar ao computador só confere ao voltar. Ler as entradas de tempos em tempos também durante o uso mostraria uma troca feita pelos botões do monitor ou um cabo solto na hora.
