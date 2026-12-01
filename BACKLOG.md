# Backlog

Ideias aprovadas ou guardadas pelo proprietário para depois. Um item daqui só vira trabalho quando ele pedir. Ao fazer um item, retire-o desta lista e registre a mudança nas notas de versão.

## Mapa e teclas

- **Passagem marcada no mapa.** Setas sobre a borda tracejada da tela selecionada, com o computador do outro lado. Adianta o visual do DeskSwitch Input.
- **"Lendo portas…" na primeira abertura.** Enquanto a lista de portas chega em segundo plano, mostrar que ela está sendo lida, no lugar de "Entradas não identificadas".

## Monitores

- **Tecla HDMI no Samsung.** O Samsung tem HDMI; com o firmware antigo ele foi para HDMI sem sinal pela escrita 6. No 1017.0 a troca aceita 5, 15 e 27, e o HDMI deve ser o 5. Liberar a tecla depois do teste de ida e volta acompanhado pelo proprietário (pendência aberta).
- **Tela encadeada pelo Samsung.** O Samsung funciona como dock pelo USB-C e repassa a imagem pela saída DP Out. Uma tela ligada ali segue a entrada do Samsung: trocar o Samsung leva as duas juntas. Mostrar esse vínculo no mapa e nos perfis depois do teste da cadeia (Latitude e MST, adiado pelo proprietário no Astra).
- **Duas imagens na mesma tela (PIP/PBP do Samsung).** Ideia do proprietário em 30/11/2026, para o futuro: o Samsung mostra o PC e o notebook ao mesmo tempo, e o cursor passaria de uma imagem para a outra dentro da mesma tela, com os dois ativos. Hoje uma tela leva a um computador só, e inteira. Faltaria saber: se o modo e a divisão podem ser lidos por DDC/CI (os códigos de PIP/PBP são de cada fabricante e não foram medidos neste monitor), que resolução cada computador passa a enxergar, e tratar uma região da tela, não a tela toda, como passagem. Primeiro passo, só leitura: ligar o PIP pelo menu do monitor e ver o que ele responde.

## Sistema

- **Digitar a senha do outro computador (tela de bloqueio).** Hoje o Windows barra: na tela de senha, no Ctrl+Alt+Del e nos pedidos de administrador só o teclado e o mouse do próprio computador funcionam, e desde a 0.35.1 o controle volta sozinho com um aviso. Para passar disso, o DeskSwitch precisaria de um serviço do Windows instalado como administrador, rodando como SYSTEM, como fazem o Mouse Without Borders (modo serviço) e o Synergy. Custos: o instalador deixa de ser só por usuário, pede administrador em cada computador (o notebook corporativo pode não permitir) e um serviço que injeta teclado na tela de senha é uma peça sensível de segurança. O proprietário disse em 01/12/2026 que se vira sem isso.
- **Dizer na tela onde o teclado e o mouse estão.** Enquanto este computador envia, o cursor dele fica parado e visível, e nada diz que as teclas estão indo para o outro. Uma etiqueta pequena junto do cursor parado ("Teclado e mouse em ADA384 · Ctrl+Alt+Shift+Home volta") evitaria achar que voltou quando não voltou (relato do proprietário em 30/11/2026).
- **Não deixar o cursor entrar numa tela que mostra o outro computador.** Quem recebe ainda deixa o cursor andar por uma tela sua que, naquele momento, mostra quem envia; ali o cursor some da vista. Com as entradas com o nome certo, quem recebe sabe disso e pode devolver o controle nessa hora, no mesmo ponto.
- **DDC/CI e o driver da AMD.** Em 30/11/2026 o Windows registrou três falhas do núcleo gráfico (LiveKernelEvent 193) no desktop com Radeon RX 6900 XT, driver de 16/11/2026. Não há prova de ligação com o DeskSwitch, mas ele fala com os monitores pelo driver de vídeo, e a 0.30.3 passou a repetir a leitura do Samsung até 4 vezes. Se voltar a acontecer só com o app aberto, medir quantas leituras o app faz por minuto e espaçar.
- **Assinar o instalador.** Sem um certificado de assinatura de código, o Windows mostra o aviso do SmartScreen na instalação e nas atualizações. Opções comparadas em 29/11/2026: SignPath Foundation (grátis para código aberto com licença OSI, build pelo GitHub Actions, editor "SignPath Foundation"), Certum Open Source (barato, no seu nome, chave na nuvem) e um certificado comum. Depende da licença. Decisão do proprietário em 29/11/2026: assinar só se o notebook corporativo exigir; até lá fica como plano.
- **Arquivos pela área de transferência.** Copiar um arquivo num computador e colar no outro. Hoje uma cópia só de arquivos fica onde está e o aviso diz isso.
- **Perceber trocas de fora enquanto você usa o PC.** Hoje o Voltar ao computador só confere ao voltar. Ler as entradas de tempos em tempos também durante o uso mostraria uma troca feita pelos botões do monitor ou um cabo solto na hora.
