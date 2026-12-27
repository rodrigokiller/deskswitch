# Roteiro de testes

Tudo o que ainda depende de um teste seu, de todas as versões, num lugar só. São cerca de 20 minutos nas partes A, B e C. As partes D e E não têm hora marcada.

- **Versão:** escrito para a 0.42.0, publicada em 27/12/2026. Atualize o desktop e o notebook antes de começar. Na 0.41.1 os testes são os mesmos, mas alguns caminhos mudam; estão no fim, em [Se você ainda está na 0.41.1](#se-você-ainda-está-na-0411).
- **Como responder:** não precisa escrever passo por passo. Basta "parte A tudo certo" ou "B3 falhou: aconteceu tal coisa". O que você disser que funciona sai das pendências.
- **Se algo travar o teclado e o mouse:** `Ctrl+Alt+Shift+Home` traz tudo de volta, em qualquer um dos dois computadores.
- Entre colchetes está a versão em que o teste nasceu.

## Parte A · No desktop, sozinho (uns 8 minutos)

- [ ] **A1 · Janela.** Em **Configurações → Geral → Tema**, troque entre Claro e Escuro e olhe os botões de minimizar, maximizar e fechar no canto da barra, e o ícone na barra de tarefas. **Certo se** aparecem bem nos dois temas. [primeira versão]
- [ ] **A2 · Bandeja.** Feche a janela pelo X. **Certo se** o ícone fica perto do relógio. Clique nele: abre o painel rápido, com as teclas de entrada de cada monitor (as do Samsung inclusive), o brilho de todos e os perfis. `Ctrl+Alt+Shift+0` abre o mesmo painel, e o botão direito tem **Sair**. Em **Geral**, escolha **Ao minimizar → Ir para a bandeja** e minimize: a janela sai da barra de tarefas. [0.30.0]
- [ ] **A3 · Brilho.** Em **Monitores**, tecla **Todos**: mova o **Brilho SDR** do ASUS e do Samsung (com o HDR do Windows ligado) e o brilho do Iiyama; depois ligue **Juntos** e mova um deles. **Certo se** cada tela muda de verdade e, com Juntos, todas acompanham. [0.30.0]
- [ ] **A4 · Brilho do VG248.** Mova o brilho dele para duas ou três posições. **Anote** em que número a barra para depois do aviso "o monitor ficou com outro valor". Se for sempre 0, eu troco o aviso vermelho por "enviado, sem confirmação" nesse monitor. [0.41.0]
- [ ] **A5 · Samsung.** Aperte **Atualizar monitores** umas três vezes, com alguns segundos entre uma e outra. **Anote** se o Samsung mostra **Falha de leitura** em alguma delas. [0.32.0]
- [ ] **A6 · Perfis.** Aplique um perfil que mexa em todos os monitores. **Certo se** eles mudam ao mesmo tempo e o resultado vem na ordem do perfil. Depois aplique um perfil só com brilho, sem entrada. **Certo se** só o brilho muda. [0.30.0 e 0.40.0]
- [ ] **A7 · Atalho de perfil.** Em **Configurações → Atalhos**, grave uma combinação para um perfil e aperte com a janela fechada. **Certo se** o perfil é aplicado. [0.30.0]
- [ ] **A8 · Manter acordado e Hora do Café.** Ligue o olho por 1 h. **Certo se** a segunda tela do ícone da bandeja fica azul. Aperte `Ctrl+Alt+Shift+C`: somem o olho, a guia Manter acordado, a parte dele no painel rápido, o item no menu da bandeja e o azul do ícone. Aperte de novo: tudo volta. **Diga** se o vermelho com azul fica; as outras três combinações estão em `validation\proposta-bandeja-acordado.png`. [0.33.0]
- [ ] **A9 · Horários.** Em **Configurações → Manter acordado → Mais opções**, ligue **Em horários marcados** com a hora de agora dentro da faixa. **Certo se** o olho acende. Depois desligue. [0.30.0]
- [ ] **A10 · As telas da 0.42.0.** Quatro olhadas rápidas:
  - Em **Configurações**, digite "bloqueio" em **Procurar opção**. **Certo se** o resultado diz "Teclado e mouse · Mais opções" e, ao clicar, a opção aparece marcada.
  - No painel do VG248, em **De quem é a tela**, clique no nome do desktop. **Certo se** a tela ganha o nome e a pergunta some.
  - Em **Configurações → Telas**, olhe **O que mostrar**. **Certo se** o mapa continua como você gosta.
  - Em **Teclado e mouse → Mais opções**, mude **Seguir as telas** e use **Voltar ao padrão**; depois **Desfazer**. **Certo se** a opção volta e depois retorna ao que você tinha posto.
- [ ] **A11 · Sobre.** Clique na versão, no canto de baixo. **Certo se** abre o Sobre. Use **Copiar diagnóstico** e cole na conversa. [0.30.0 e 0.40.0]

## Parte B · Entre o desktop e o notebook (uns 10 minutos)

Os dois na mesma versão, pareados e conectados. Desktop em **Enviar e receber**; notebook em **Enviar e receber**, com o desktop **Acima** em **Onde fica**.

- [ ] **B1 · Subir e descer com o mouse do desktop.** Do Iiyama entre no ASUS e suba. **Certo se** o cursor cai no VG248, no mesmo ponto. Do VG248 desça para o ASUS e saia pela direita: deve cair no Iiyama. Do Samsung, na parte de cima, saia pela direita: deve cair na tela do desktop que encosta ali. [0.41.1]
- [ ] **B2 · Subir com o mouse do notebook.** Do ASUS, suba. **Certo se** o cursor aparece direto no VG248, acima do ponto de onde saiu; ao descer, volta para o notebook no ASUS, no mesmo ponto. [0.41.1]
- [ ] **B3 · Sessão esquecida.** Com o mouse do notebook, passe para o desktop e largue. Um segundo depois, com o mouse do desktop, entre na tela do notebook. **Certo se** passa, e o histórico diz **o mouse daqui tomou a vez**. [0.41.1]
- [ ] **B4 · Depois do bloqueio.** Bloqueie o desktop com `Win+L`, destrave, passe para o notebook e digite uma palavra com L. **Certo se** a letra sai na primeira vez. [0.41.1]
- [ ] **B5 · Os dois atalhos de volta.** Em **Configurações → Atalhos** deve existir a linha **Trazer só o teclado e o mouse**. Com o teclado e o mouse no notebook, aperte `Ctrl+Alt+Shift+End`. **Certo se** só eles voltam e as telas ficam onde estão. Passe de novo e aperte `Ctrl+Alt+Shift+Home`, uma vez em cada teclado. **Certo se** volta tudo, telas inclusive. [0.38.0 e 0.41.0]
- [ ] **B6 · Tela protegida.** Com o cursor no notebook, aperte `Ctrl+Alt+Del` no teclado do desktop. **Certo se** a tela protegida abre no desktop e, ao sair dela, o cursor está no desktop e nenhuma tecla ficou presa no notebook. Repita com `Win+L`. [0.38.0]
- [ ] **B7 · Rede caindo.** Com o cursor no notebook, desligue o Wi-Fi dele. **Certo se** o cursor volta para o desktop em uns 4 segundos. Religue. [0.38.0]
- [ ] **B8 · Arrastar uma janela.** No notebook, arraste uma janela em direção à borda por onde o cursor volta. **Certo se** ela para na borda, sem ser largada; soltando o botão e empurrando de novo, o cursor volta. [0.38.0]
- [ ] **B9 · Notebook bloqueado.** Bloqueie o notebook, passe o cursor para ele e clique. **Certo se**, quando a senha aparece, o cursor volta sozinho para o desktop e um aviso perto do relógio diz o motivo; empurrar de novo não passa enquanto a senha estiver na tela. Digite a senha no teclado do notebook e passe outra vez: aí funciona. **Diga** se o cursor voltou perto de onde saiu. [0.35.1]
- [ ] **B10 · Histórico.** Em **Configurações → Teclado e mouse**, **Ver histórico**. **Certo se** a janela mostra dez sessões por vez, cada uma com o relato dos dois computadores. [0.40.0]
- [ ] **B11 · Área de transferência.** **Enviar e receber** no desktop e **Só receber** no notebook. Copie um texto no Bloco de Notas do desktop e cole no notebook; depois uma captura (`Win+Shift+S`) colada no Paint. **Certo se** os dois chegam. Copie uma senha do gerenciador de senhas e depois um arquivo: os dois devem ficar no desktop, com um aviso na página. [0.32.0]
- [ ] **B12 · Importar perfis.** No desktop, **Perfis → Importar**. **Certo se** os perfis do notebook que mexem no Samsung e no ASUS aparecem com as telas daqui, e um que mexa só na tela do notebook aparece travado. Importe um, troque o nome pelo lápis e use **Aplicar perfil**. Repita no notebook. [0.37.0 e 0.38.0]
- [ ] **B13 · Sincronização.** Quatro olhadas: uma troca de entrada pedida num computador acontece no monitor do outro; **Manter acordado → Todos** liga os dois; um perfil com **Manter acordado ao aplicar** marcado para o notebook liga o notebook; trocar o nome deste computador em **Configurações → Telas** muda o nome que o outro mostra. [0.30.0]
- [ ] **B14 · No notebook.** Abra o DeskSwitch nele. **Certo se** a tela do próprio notebook aparece como **Tela do notebook**, sem teclas e sem falha. [0.32.0]

## Parte C · Perguntas rápidas (uns 2 minutos)

- [ ] **C1 · O mouse.** Qual é o modelo (está escrito embaixo dele)? O teclado fica sempre no cabo? Preciso disso para o primeiro teste com a placa.
- [ ] **C2 · O visual.** Usando o app no dia a dia, tem alguma tela que você mudaria?
- [ ] **C3 · Os README.** Passe os olhos no [README em português](../README.pt-BR.md) e no [em inglês](../README.md), principalmente na lista de monitores citados e na frase sobre o Windows ARM, e diga o que mudar.
- [ ] **C4 · No notebook de trabalho.** Feche a janela **Serviços** e o PowerShell de administrador, abra um PowerShell normal e rode `sc.exe query DeskSwitchLockService`. **Certo se** aparece o erro 1060 (o serviço não existe). Se ainda aparecer o serviço, reinicie o notebook e confira de novo; só se continuar, rode outra vez o comando de remover, como administrador.

## Parte D · Para reparar no dia a dia

Sem hora marcada: conte quando acontecer.

- **D1 · Atualização.** Na próxima versão, aparece "Baixando" e depois "Preparando" no canto de baixo, e **Reiniciar e atualizar** deve fechar e reabrir o app em 5 a 10 segundos, sem janela de instalador. Conte quanto levou em cada computador. Enquanto um dos dois ainda estiver na versão antiga, a página da Sincronização deve mostrar uma linha pedindo para atualizá-lo. Se a troca falhar, o app volta na versão anterior e o registro fica em `%LOCALAPPDATA%\deskswitch-updater\staged\swap.log`. [0.38.0 e 0.40.0]
- **D2 · Voltar ao computador.** Quando o desktop ficar parado até as telas apagarem e o ASUS trocar para o notebook: ao voltar, um aviso deve aparecer acima do mapa e perto do relógio, e **Trazer de volta** deve funcionar. Vale também para a escolha **Trazer as telas de volta**, em **Configurações → Telas → Ao voltar ao computador**. [0.30.0]
- **D3 · O olho por mais tempo.** Com o olho ligado por 30 minutos ou mais, a tela não deve apagar. [0.30.0]
- **D4 · Jogo na frente.** Se o cursor voltar a travar no notebook com o jogo aberto no desktop: guarde o que você fazia (o último clique foi no jogo? algum botão segurado?), volte com `Ctrl+Alt+Shift+Home` e abra **Ver histórico** no desktop. Se a minha leitura estiver certa, a sessão mostra **movimentos com o cursor tirado do lugar por outro programa** e o nome do executável do jogo. [0.40.0]

## Parte E · Quando quiser

Dois testes mais demorados, que não cabem nos 20 minutos.

- **E1 · Tela de bloqueio com o serviço (uns 5 minutos, pede administrador).** Só num computador que não seja o de trabalho. Em **Configurações → Teclado e mouse → Mais opções → Alcançar a tela de bloqueio**, escolha **Sim**. O Windows pede o administrador, com fornecedor desconhecido, porque o programa ainda não é assinado. **Certo se** o estado vira **Serviço instalado e ativo**. Bloqueie esse computador (`Win+L`), passe o cursor do outro para ele, clique e digite a senha pelo teclado do outro. Depois escolha **Não**: deve voltar a **Serviço não instalado** sem pedir administrador. Se algo falhar, me mande `C:\Program Files\DeskSwitch\LockService\service.log`: ele diz o que aconteceu, nunca o que foi digitado. [0.40.0]
- **E2 · Seguir o switch USB (uns 3 minutos, dá para fazer sem o switch).** Em **Configurações → Teclado e mouse → Mais opções → Outros caminhos**, **Abrir** o Switch USB e ligar **Seguir o switch USB**. Com a lista de aparelhos aberta, tire e ponha o cabo do teclado e escolha o aparelho marcado com **Mudou agora**. Escolha um perfil para **Quando sair deste computador** e outro para **Quando chegar a este computador**. Tire o cabo. **Certo se** em uns 3 segundos o perfil de saída é aplicado, um aviso perto do relógio diz qual e a janela continua na guia em que estava. Ponha de volta e veja o de chegada. Suspender e acordar o computador não deve aplicar nada. [0.39.0]

## Se você ainda está na 0.41.1

Os testes valem igual, com estas diferenças de caminho:

- **A9, E1 e E2:** não existe Mais opções. As opções do Manter acordado ficam à vista na página dele; **Alcançar a tela de bloqueio** e **Seguir as telas** ficam à vista em Teclado e mouse; o **Switch USB** é uma das três teclas no alto de Teclado e mouse.
- **A10:** pule. Na 0.41.1, o dono da tela se escolhe pelo lápis de **Computadores por entrada**, no painel do monitor.
- **B13 e D2:** o nome e **Ao voltar ao computador** ficam em **Configurações → Telas**, no bloco **Este computador**, nas duas versões.

## O que eu já testei e o que não consigo testar

Tudo acima foi testado por mim com monitores simulados e, o que é entre computadores, com dois DeskSwitch de teste pareados nesta máquina. O que só você consegue ver: os monitores de verdade, os dois computadores de verdade pela rede, a tela de senha do Windows, os atalhos e os avisos do Windows e o X da janela. Os testes automáticos nunca mexem nos seus monitores, no seu teclado e mouse, na sua área de transferência nem nos serviços do Windows.
