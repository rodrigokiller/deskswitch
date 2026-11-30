# Backlog

Ideias aprovadas ou guardadas pelo proprietário para depois. Um item daqui só vira trabalho quando ele pedir. Ao fazer um item, retire-o desta lista e registre a mudança nas notas de versão.

## Mapa e teclas

- **Passagem marcada no mapa.** Setas sobre a borda tracejada da tela selecionada, com o computador do outro lado. Adianta o visual do DeskSwitch Input.
- **"Lendo portas…" na primeira abertura.** Enquanto a lista de portas chega em segundo plano, mostrar que ela está sendo lida, no lugar de "Entradas não identificadas".

## Monitores

- **Tecla HDMI no Samsung.** O Samsung tem HDMI; com o firmware antigo ele foi para HDMI sem sinal pela escrita 6. No 1017.0 a troca aceita 5, 15 e 27, e o HDMI deve ser o 5. Liberar a tecla depois do teste de ida e volta acompanhado pelo proprietário (pendência aberta).
- **Tela encadeada pelo Samsung.** O Samsung funciona como dock pelo USB-C e repassa a imagem pela saída DP Out. Uma tela ligada ali segue a entrada do Samsung: trocar o Samsung leva as duas juntas. Mostrar esse vínculo no mapa e nos perfis depois do teste da cadeia (Latitude e MST, adiado pelo proprietário no Astra).

## Sistema

- **Tecla presa ao seguir as telas (corrigir antes de religar o Teclado e mouse).** Com **Seguir as telas** ligado, se as telas passam para o outro computador enquanto uma tecla está apertada (um atalho de perfil, por exemplo), o processo do teclado engole a soltura dessa tecla e o Windows continua achando que ela está apertada, até ser apertada de novo. O mesmo vale para qualquer tecla ou botão apertado no instante em que o envio começa. Correção: guardar o que estava apertado ao começar a enviar e deixar a soltura passar. Achado lendo o código em 30/11/2026, sem confirmação de que aconteceu no PC do proprietário.
- **DDC/CI e o driver da AMD.** Em 30/11/2026 o Windows registrou três falhas do núcleo gráfico (LiveKernelEvent 193) no desktop com Radeon RX 6900 XT, driver de 16/11/2026. Não há prova de ligação com o DeskSwitch, mas ele fala com os monitores pelo driver de vídeo, e a 0.30.3 passou a repetir a leitura do Samsung até 4 vezes. Se voltar a acontecer só com o app aberto, medir quantas leituras o app faz por minuto e espaçar.
- **Assinar o instalador.** Sem um certificado de assinatura de código, o Windows mostra o aviso do SmartScreen na instalação e nas atualizações. Opções comparadas em 29/11/2026: SignPath Foundation (grátis para código aberto com licença OSI, build pelo GitHub Actions, editor "SignPath Foundation"), Certum Open Source (barato, no seu nome, chave na nuvem) e um certificado comum. Depende da licença. Decisão do proprietário em 29/11/2026: assinar só se o notebook corporativo exigir; até lá fica como plano.
- **Arquivos pela área de transferência.** Copiar um arquivo num computador e colar no outro. Hoje uma cópia só de arquivos fica onde está e o aviso diz isso.
- **Perceber trocas de fora enquanto você usa o PC.** Hoje o Voltar ao computador só confere ao voltar. Ler as entradas de tempos em tempos também durante o uso mostraria uma troca feita pelos botões do monitor ou um cabo solto na hora.
