# DeskSwitch

## Produto

Gerenciador local de monitores e periféricos para Windows 11.

Permite compartilhar uma estação de trabalho entre computadores sem exigir uma topologia específica de vídeo ou periféricos.

## Módulos

A ordem de desenvolvimento é Core, Profiles, Sync, Input e USB opcional. O Awake entrou a pedido do proprietário, antes do Input.

| Módulo              | Responsabilidade                                                                                                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DeskSwitch Core     | Detecção, controle DDC/CI, identificação, topologia e diagnóstico de monitores, incluindo MST conforme a validação de hardware.                                                     |
| DeskSwitch Profiles | Configurações da estação por monitor, acionamento manual, atalhos globais opcionais e futura restauração quando a montagem permitir.                                                |
| DeskSwitch Sync     | Pareamento opcional na rede local. Sincroniza configurações e estados confirmados e permite delegar um comando à instância que alcança o monitor.                                   |
| DeskSwitch Input    | Compartilha teclado e mouse entre computadores pareados. A rota do cursor usa a posição física configurada das telas e o computador associado à entrada confirmada de cada monitor. |
| DeskSwitch USB      | Segue um switch USB de botão e aplica perfis; DeskHop a caminho.                                                                                                                    |
| DeskSwitch Awake    | Mantém acordado o computador onde a instância roda, por tempo, até um horário, até desligar ou por gatilhos; cada instância decide por si e pode estender o modo aos pareados.      |

O Core e os perfis manuais funcionam localmente. Ao trocar o Samsung de DP para USB-C, a futura rota do cursor poderá levar ao computador ligado à nova entrada depois da confirmação da troca. Entrada desconhecida ou associação ausente deixam o destino da passagem indeterminado.

Referências por área. PowerToys PowerDisplay, Twinkle Tray, Monitorian, ControlMyMonitor, BetterDisplay e ddcutil para monitores, brilho e contraste. Mouse Without Borders, Deskflow, Synergy, Input Leap e Barrier para teclado e mouse. display-switch para a troca de entrada disparada por um dispositivo USB (módulo USB). Deskflow, Synergy, Input Leap, Barrier e ddcutil são GPL: estudar a arquitetura e o comportamento, sem copiar código. PowerToys (com PowerDisplay e Mouse Without Borders), Twinkle Tray, Monitorian e display-switch são MIT: um trecho só entra com o aviso de licença.

## Monitores

- Detectar monitores e identificar suas características.
- Ao abrir, mostrar somente a tela da marca enquanto a primeira consulta de monitores, conexões e entradas atuais está em andamento. Mostrar o painel após o diagnóstico, inclusive com resultados parciais, nenhum destino ou erro. Atualizações posteriores não ocultam o painel. Portas anunciadas não comprovam que há uma fonte com sinal.
- Exibir a lista salva por caminho, modelo e conector. Na abertura, ler a entrada atual e consultar a lista em segundo plano quando estiver ausente ou tiver sete dias. **Atualizar monitores** e Reler portas permitem renovar a lista manualmente. O Diagnóstico exibe a data da última leitura da lista.
- Trocar a entrada por DDC/CI imediatamente ao clicar na porta dentro da representação do monitor ou no painel lateral, sem diálogo nem segunda lista de monitores. Somente escrever em alvo físico identificado e em entrada anunciada. Reler para distinguir comando enviado de troca confirmada.
- **Entradas definidas pelo proprietário** (aprovado em 01/12/2026; muda a regra acima para esses monitores). Num monitor que anuncia a lista errada, incompleta ou nenhuma, o lápis de **Trocar entrada** abre **Entradas deste monitor**: cada entrada é um código com um nome. O código vem de uma leitura (trocar a entrada pelos botões do monitor e usar **Adicionar a entrada atual**) ou é digitado; uma entrada digitada e nunca lida ali fica tracejada até o app encontrá-la no monitor. As entradas do proprietário ficam no lugar da lista do monitor ou depois dela, por escolha. Com elas, o app escreve nessas entradas, e só quando a leitura atual, feita na hora, é uma das entradas entre as quais o monitor é trocado: nunca às cegas. Encontrado numa entrada que ninguém definiu, o monitor não é trocado até ela ser adicionada. A confirmação continua sendo a releitura. Elas valem no mapa, no painel, nos perfis, no painel rápido e para os pareados, que recebem os nomes. Ficam guardadas pela identidade física do monitor (ou pelo caminho e modelo, sem ela), em `monitor-inputs.json`. A troca entre entradas definidas segue a sequência comprovada no Samsung da bancada, que é um monitor assim: ler, esperar cerca de um segundo, escrever uma única vez e reler por até 20 segundos, até duas respostas seguidas darem o destino, sem contar contra as leituras que não vêm. Leitura tolerante, para os monitores de outras pessoas: da resposta ao VCP 0x60 vale o byte da entrada (o padrão dá um byte, e alguns monitores enchem o outro), listas de portas escritas sem espaço são lidas, e a escrita pela lista do próprio monitor espera um instante depois da leitura que a antecede. Fora do Samsung, nada disso foi provado em monitor de verdade ainda.
- A tela do próprio computador (conexão interna, LVDS, DisplayPort ou UDI embutidos) não usa DDC/CI: aparece como **Tela do notebook** quando não tem apelido, sem leitura, teclas, níveis por DDC/CI ou aviso de falha, e não é compartilhada com os computadores pareados. Ela continua no mapa e na passagem do cursor.
- Uma leitura da entrada sem resposta é repetida algumas vezes no mesmo instante e, se continuar sem resposta, mais uma rodada depois; só então aparece como falha.
- **Entradas comprovadas em bancada** (decisão do proprietário em 01/12/2026; substitui a exceção por número de série no código). O Samsung da [bancada local](./scripts/ddc/README.md#ensaio-de-escrita-no-samsung), com o firmware comunitário 1017.0, anuncia entradas que não tem e responde 15, 27 e 5 para DisplayPort, USB-C e HDMI, comprovados por escrita, releitura e imagem. Na primeira vez que um computador lista esse exemplar (pelo serial do EDID, o mesmo nas duas entradas, e só pelo DisplayPort, direto ou levado pelo cabo USB-C), essas três entradas são salvas como as entradas definidas dele, no lugar da lista do monitor. Daí em diante o Samsung é um monitor com entradas definidas como qualquer outro: mesmas teclas, mesmos perfis, mesma troca, e o proprietário pode renomear, acrescentar ou remover. Isso acontece uma vez só por computador: removidas pelo proprietário, elas não voltam sozinhas (`proven-inputs.json` guarda quem já recebeu). O HDMI foi comprovado pelo DisplayPort do desktop, na ida e na volta, sem aparelho ligado nele; a partir do USB-C de um notebook ainda não foi testado. A lista DDC original continua no Diagnóstico. Um computador pareado numa versão anterior ainda informa esse monitor do jeito antigo, e os nomes das três entradas são mantidos para ele.
- Manter visíveis as portas já lidas do mesmo destino durante a troca e a atualização. Distinguir a entrada solicitada da confirmada pela releitura. A última lista conhecida não comprova uma conexão nem basta para autorizar uma escrita. Quando a lista e o código lido se contradisserem, mostrar os códigos no diagnóstico sem adivinhar a fonte física.
- Representar a disposição dos monitores. A ajuda do mapa permite prever quais telas compartilham bordas na disposição do Windows e exibe o computador associado à entrada confirmada de cada destino. A prévia serve para inspecionar a configuração local.
- Personalizar nomes de monitores e entradas.
- Associar um nome de computador a cada entrada conhecida no painel local. Guardar por caminho, modelo, conector e código de entrada. Exibir o nome associado no painel e no mapa quando a entrada estiver confirmada. A associação local é informada pelo proprietário e não substitui a futura identidade do computador pareado.
- O apelido do monitor é local e não substitui sua identidade técnica. Com a Sincronização, o apelido que um computador pareado deu a uma tela aparece nos outros para a mesma tela física, pela chave do EDID, até que eles deem o seu; o apelido local vem sempre primeiro. Nunca associar por número de tela ou por coincidência de modelo. Sem apelido, a tela mostra a marca (pelo código do fabricante no EDID) e o modelo.
- Exibir limitações e erros de comunicação.

## Topologia e compatibilidade

- Prever HDMI e DisplayPort diretos, USB-C com DisplayPort Alt Mode, docks, adaptadores, DisplayPort MST e daisy chain, monitores com hub USB ou KVM, switches USB manuais ou programáveis, telas internas e displays virtuais. Prever não significa detectar, controlar ou certificar todas essas combinações.
- Distinguir monitor físico (equipamento), display lógico (superfície apresentada pelo sistema), caminho de conexão (origem e destino observados) e entrada de vídeo do monitor. Um conector pode servir vários destinos. Um display virtual não exige um monitor físico correspondente.
- Registrar separadamente capacidade de controle, estado da comunicação e dependências conhecidas entre dispositivos. Um caminho ativo não confirma suporte a DDC/CI, a entrada selecionada nem a fiação intermediária. Admitir dependências desconhecidas e futura associação manual.
- A identidade persistente não pode depender apenas de `DISPLAYn`, ordem ou handle temporário. Conciliar evidências do equipamento e do caminho entre enumerações. Se forem insuficientes para distinguir dispositivos, não reassociar perfis por adivinhação.
- Mudanças de entrada ou de conexão podem remover destinos a jusante em MST. Reenumerar quando necessário, distinguir indisponibilidade de exclusão e preservar nomes e perfis. Não reutilizar handles de uma enumeração invalidada.
- A interface futura deve se adaptar à quantidade, posição e orientação dos displays, sem supor uma grade fixa ou codificar modelos. Todas as funções de vídeo devem operar sem integração USB.

Cenário de validação ainda não comprovado: desktop com RX 6900 XT ligado aos quatro monitores conforme as portas disponíveis; Latitude 3420 por USB-C ao Samsung LS27A600U vertical, deste por DP Out/MST ao Iiyama G2730HSU-B1 à direita, e por HDMI direto do notebook ao ASUS VG279QM principal. O ASUS VG248 superior fica inicialmente apenas no desktop. Este cenário não é uma lista de compatibilidade nem uma regra de implementação.

Referência para o diagnóstico futuro: [PowerToys PowerDisplay: design](https://microsoft.github.io/PowerToys/modules/powerdisplay/design/). Consultar os caminhos de origem/destino com `QueryDisplayConfig` e os nomes/caminhos com `DisplayConfigGetDeviceInfo`; tratar a consulta como um retrato mutável, não como inventário físico completo. Na camada DDC/CI, um `HMONITOR` pode corresponder a vários monitores físicos. Liberar os handles físicos adquiridos com a função correspondente de Dxva2, inclusive se a comunicação falhar.

## Perfis

- Definir, para cada monitor, a entrada desejada e os níveis de imagem (brilho, contraste e brilho SDR nas telas com HDR). Cada item é opcional: o que fica em branco é mantido. Um perfil só com imagem é um perfil de brilho.
- Opcionalmente, dias da semana e horário em que o perfil se aplica sozinho, enquanto o aplicativo estiver aberto, pelas mesmas regras do clique. Desligado em cada perfil até o proprietário ligar. Um horário que passou com o computador desligado, suspenso ou o app fechado não é aplicado depois; se a janela estiver ocupada, o app tenta mais três vezes, a cada meio minuto. Um perfil que se aplica sozinho (em horário, ou pelo switch USB) não muda a guia em que a janela está: o resultado aparece na barra de baixo, e um clique nele leva a Monitores. Um perfil pedido por atalho, pela bandeja ou pelo painel rápido continua abrindo Monitores.
- Opcionalmente, o modo do Manter acordado que o perfil define neste computador e em cada computador pareado (desligado, 30 min a 4 h, ou sempre). Um perfil pode ter só isso. Ao aplicar, as entradas e a imagem vêm primeiro; depois este computador muda na hora e cada pareado conectado recebe o pedido e responde. O resultado lista cada computador.
- Ao aplicar, ajustar a imagem antes das entradas, enquanto o monitor ainda responde pela conexão deste computador, e mostrar o resultado de cada nível e de cada troca.
- Criar, editar e remover perfis.
- Aplicar perfis manualmente, sem revisão intermediária, com resultado por monitor. Criar, salvar, abrir o aplicativo e atualizar a topologia nunca aplicam um perfil. Cada perfil pode ter um atalho global gravado pelo proprietário (Ctrl, Alt ou Win com outra tecla; F13 a F24 sozinhas), válido enquanto o aplicativo estiver aberto, inclusive na bandeja. O atalho aplica as mesmas regras do botão. Perfis antigos com Ctrl+Alt+Shift+1 a 9 mantêm o atalho. Uma combinação não serve a duas ações do app; a interface indica quando o Windows não a disponibiliza.
- Permitir distribuições diferentes entre computadores.
- Restaurar o estado anterior quando tecnicamente possível.
- Importar perfis de um computador pareado e conectado, sempre por escolha do proprietário: **Perfis → Importar** lista os perfis de cada pareado como ficariam aqui. Os monitores são casados pela identidade física (a mesma da Sincronização), nunca pelo caminho do Windows. O que este computador não alcança, ou que o outro não está vendo naquele momento, fica de fora e é dito. O atalho e o horário não vêm, para não disparar nos dois. O Manter acordado vem com os lados trocados: "este computador" de lá é o pareado daqui. Um nome que já existe aqui vira "Nome (de Computador)". Um perfil que já existe aqui com o mesmo efeito, com qualquer nome, não é copiado de novo, e um sem nenhum monitor ao alcance não é oferecido. É uma cópia sem vínculo: mudar um lado não muda o outro. Importar só salva; não aplica o perfil nem altera monitor. Cada computador entrega a lista só a um pareado que pedir, e só copia de uma lista que ele mesmo pediu. Os dois precisam da 0.37.0 ou mais nova. Na lista, um lápis dá à cópia um nome à escolha; se esse nome já existir aqui, vale a mesma regra do nome repetido.

## Periféricos

O teclado e o mouse chegam aos outros computadores por caminhos que convivem, cada um com o seu estado, em **Configurações → Teclado e mouse**: **Rede** (o DeskSwitch Input), **Switch USB** e **DeskHop**.

- **Seguir o switch USB** (aprovado em 01/12/2026). Um switch USB de botão não aceita comando nem avisa nada: o DeskSwitch só percebe um aparelho USB deste computador chegando ou saindo. Desligado até o proprietário ligar e escolher o aparelho que passa pelo switch, apontado ao apertar o botão com a lista aberta. O aparelho é conhecido pelo fabricante e produto (VID e PID).
  - Para cada sentido, chegar e sair, o proprietário escolhe um perfil ou nada. O perfil é aplicado como um clique, uma vez, quando a mudança se firma por alguns segundos.
  - Nada é aplicado na primeira olhada, ao abrir o app, ao acordar o computador (os aparelhos voltam um a um), numa piscada do USB ou quando a listagem falha.
  - Cada computador aplica o seu próprio perfil: o DeskSwitch precisa estar aberto em quem deve agir. Uma janela ocupada recebe novas tentativas, como um perfil em horário.
  - A listagem só lê, num processo próprio; nenhum aparelho é aberto ou alterado. Instâncias de teste nunca listam o USB do proprietário.
  - Quando o perfil pedido pelo switch termina, um aviso perto do relógio diz onde o teclado e o mouse estão e como o perfil foi (aplicado, quantos confirmados, ou não aplicado porque a janela estava ocupada). Um clique no aviso abre a janela. Sem perfil escolhido para aquele sentido, não há aviso.
- **DeskHop** (decidido em 01/12/2026 como o hardware padrão). Por enquanto o app só diz se há uma placa ligada a este computador. Com o programa original a placa não informa o lado ativo nem aceita comando; ver e trocar o lado depende de um programa adaptado por nós, a fazer quando as placas chegarem, mantendo a compatibilidade com o original. O [estudo de viabilidade](./docs/hardware.pt-BR.md) de 01/12/2026 propõe a arquitetura (a disposição das telas fica no aplicativo, a placa só obedece a troca de lado e nunca guarda nem cria teclas); ela ainda não foi aprovada, e o Teclado e mouse atual não muda antes disso.
- O destino dos periféricos é independente das entradas de vídeo: são os perfis que os ligam.

## Primeiro uso

- Aprovado em 01/12/2026. Na primeira vez que a janela abre num computador, uma placa como a do Sobre mostra o que o DeskSwitch encontrou: cada monitor com **Responde** e as entradas, **Responde** sem uma lista que sirva (com o caminho para definir as entradas), ou **Não respondeu**, com a dica de ligar o DDC/CI no menu do monitor e a tecla **Ler de novo**. A tela do próprio notebook é dita como tal.
- Depois, dois passos opcionais, que só levam aonde cada coisa é feita: **Dar nomes** abre os Computadores por entrada do primeiro monitor com teclas, e **Abrir Sincronização** abre essa página.
- O guia só lê. Fechado uma vez (Começar a usar, Esc, o X ou o fundo), não abre mais sozinho naquele computador e continua em **Sobre → Primeiro uso**. Quem já usava o app o vê uma vez ao atualizar para a 0.39.0. Instâncias de teste só o mostram quando o teste é sobre ele.

## Regras

- Exibir o estado atual antes dos controles.
- Diferenciar estado confirmado, último estado conhecido e estado desconhecido.
- Não executar alterações automáticas por padrão.
- Não garantir reversibilidade sem suporte confirmado.
- Falhas individuais não impedem operações nos demais dispositivos.
- Monitores incompatíveis continuam visíveis com o motivo.
- Operações de hardware não bloqueiam a interface.
- Funcionamento local, sem conta ou telemetria.
- Português do Brasil e inglês.

## Escopo da versão local

Detecção, diagnóstico automático de leitura, controles individuais de entrada e aplicação manual de perfis de entradas. Não altera resolução, posição nem tela principal.

Teste relatado pelo proprietário com ControlMyMonitor: a troca de entrada funcionou no Iiyama G2730HSU-B1, com o desktop em DisplayPort (VCP 0x60, valor decimal 15) e o notebook em HDMI (17). O retorno por uma fonte inativa segue em validação. Ao desconectar outro monitor, o Iiyama passou de DISPLAY3 para DISPLAY2. Essa observação não comprova o controle pelo DeskSwitch, os demais monitores nem a cadeia MST. Não há retorno automático.

## Imagem

- Brilho (VCP 0x10) e contraste (0x12) por monitor, só quando o painel de imagem está aberto. Abrir lê; nada é escrito sem mover um controle. Um processo próprio mantém os monitores abertos, envia o valor mais recente durante o arrasto, uma escrita por vez e com intervalo entre comandos ao mesmo monitor, e confere por releitura.
- Com o HDR do Windows ligado numa tela, avisar que o brilho por DDC/CI pode não mudar a luz de fundo e oferecer o brilho SDR do Windows (o controle de Configurações → Tela → HDR), lido pela API documentada e escrito pela chamada não documentada que as ferramentas da comunidade usam, sempre conferido por releitura. O HDR é detectado pelo modo de cor ativo (Windows 11 24H2), que separa HDR de verdade do gerenciamento automático de cor.
- Todos os monitores juntos: a tecla **Todos** no trilho de números troca o painel pelo brilho de cada monitor e o controle **Juntos**, que leva cada um à mesma proporção da sua faixa. O mesmo quadro abre no painel rápido da bandeja.

## Sincronização (DeskSwitch Sync)

- Desligada por padrão. Ligada, anuncia o computador na rede local por UDP (identificador, nome e porta; portas 47820 e 47821) e aceita conexões TCP só de computadores pareados. Não usa servidor externo nem a internet.
- O pareamento exige o mesmo código de seis dígitos confirmado nos dois computadores. Cada computador guarda a chave pública do outro em `sync.json`; a chave privada nunca sai do computador. Cada conexão troca chaves X25519 novas e cifra as mensagens com AES-256-GCM.
- Os computadores pareados compartilham os monitores que veem, a entrada confirmada de cada um e os nomes de computador por entrada. O mesmo monitor é reconhecido pela chave física do EDID, não pelo caminho do Windows: fabricante e série quando a série é um texto com letras e números (alguns monitores mudam o código de produto conforme a entrada), e fabricante, produto e série quando ela é só um número. Chaves de um computador pareado em versão anterior, que sempre levavam o produto, são lidas do mesmo jeito.
- Um computador pode pedir a outro a troca de um monitor que só o outro alcança. A troca segue as mesmas regras do clique local, e o resultado vem da releitura de quem a fez.
- Um nome de computador salvo localmente vale sobre o recebido. Desfazer o pareamento num lado remove nos dois.
- O estado do Manter acordado de cada computador viaja junto, e um pareado pode pedir o modo manual de outro (veja Manter acordado).
- Cada computador diz aos pareados a versão do DeskSwitch que roda (desde a 0.38.0). A lista de pareados mostra essa versão e marca quando é diferente da deste computador, porque algumas funções entre computadores pedem a mesma versão nos dois.

## Bandeja e painel rápido

- Um ícone na bandeja do Windows enquanto o app roda. Clique: painel rápido com o brilho de todos os monitores, os perfis e o Manter acordado. Botão direito: abrir, painel rápido, perfis, Manter acordado e Sair. Atalho global `Ctrl+Alt+Shift+0` para o painel, que pode ser desligado. Enquanto o Manter acordado segura este computador, a segunda tela da marca no ícone fica azul (escolha do proprietário em 30/11/2026).
- O painel rápido lê o que o processo principal já sabe (monitores e entradas confirmadas) e relê os níveis ao abrir. As teclas de entrada de cada monitor trocam pelo mesmo caminho de um pedido de computador pareado, com as mesmas regras do clique no mapa (inclusive as entradas definidas pelo proprietário), e a janela principal mostra o resultado como se fosse sua tecla. Um perfil acionado ali é aplicado pela janela principal, com as mesmas regras do clique, e o painel mostra quantas mudanças foram confirmadas. O painel só alcança os canais do que mostra.
- Fechar a janela mantém o app na bandeja, por escolha do proprietário; na primeira vez o ícone avisa. **Sair**, no menu do ícone, encerra tudo. Opcional: minimizar também manda a janela para a bandeja.
- Atalhos globais configuráveis em Configurações → Atalhos: abrir o painel rápido (`Ctrl+Alt+Shift+0` de início), abrir o DeskSwitch, ligar e desligar o Manter acordado, trazer as telas, a Hora do Café (`Ctrl+Alt+Shift+C` de início) e um por perfil. Enquanto uma combinação é gravada, todos os atalhos do app se afastam para as teclas chegarem à página. Uma busca filtra a lista pelo nome ou pelas teclas. Uma combinação que outro atalho já usa não é tomada: o campo continua gravando, diz de quem ela é e oferece **Ver os dois**, que reduz a lista aos dois atalhos; se o outro for removido, a combinação é oferecida de volta. Um padrão novo que o proprietário nunca escolheu cede a um perfil que já usava a mesma combinação. Instâncias de teste nunca registram atalhos no Windows.
- Voltar e avançar: a janela guarda os lugares por onde passou (guia, página de Configurações, lista de atalhos reduzida), como um navegador. As setas da barra de título, `Alt+←`, `Alt+→` e os botões laterais do mouse andam por eles. Voltar a um lugar devolve a rolagem, a busca e o campo de atalho que estava sendo gravado.
- Uma instância por computador: abrir de novo traz a janela de volta. O instalador é por usuário e instala em `%LOCALAPPDATA%\Programs\DeskSwitch`; os dados ficam em `%APPDATA%\DeskSwitch`. Iniciar com o Windows (app instalado) abre direto na bandeja. Abrir o app de novo traz a janela de volta.

## Este computador e voltar a ele

- Nome deste computador em Configurações (de início, o nome do Windows): é o nome que os pareados veem, e as entradas com o mesmo nome são as que mostram este computador. O "na tela" do Manter acordado usa esse nome quando nenhum outro foi escolhido.
- Voltar ao computador: alguns monitores trocam de entrada sozinhos quando a imagem deste computador some (telas apagadas por inatividade, suspensão). Depois de um minuto sem uso, o app lê a entrada de cada monitor; ao voltar (depois de pelo menos dois minutos fora, de bloquear ou de suspender), lê de novo. Monitores em outra entrada, sem uma troca pedida pelo DeskSwitch neste ou num computador pareado, são o que mudou sozinho.
- O que fazer é escolha do proprietário: **Avisar** (padrão; nada é enviado aos monitores), **Trazer as telas de volta** (troca de volta sozinho e avisa) ou **Nada**. O aviso aparece acima do mapa e perto do relógio; um clique no aviso traz de volta.
- **Trazer as telas para este computador** (atalho `Ctrl+Alt+Shift+Home`, menu da bandeja, Configurações): leva cada monitor à entrada com o nome deste computador ou, sem ela, à entrada que mostrava quando o proprietário saiu. Funciona sem nenhuma tela à vista e é um pedido do proprietário, então vale também sobre trocas pedidas.
- Instâncias de teste nunca observam a presença real: um cenário simulado representa a ausência.

## Manter acordado (DeskSwitch Awake)

- Modos manuais: desligado, 30 min, 1 h, 2 h, 4 h, até um horário ou sempre; com a tela ligada ou só o computador. Um modo com tempo termina sozinho e fica desligado depois de reabrir.
- Gatilhos automáticos, que valem mesmo com o modo desligado: enquanto um programa escolhido estiver aberto; enquanto um monitor mostrar este computador (entrada confirmada cujo computador associado tem o nome escolhido; com o gatilho ligado, as entradas são relidas a cada minuto); e em horários marcados (dias da semana e uma faixa de horas no relógio local, que pode passar da meia-noite).
- Proteções nos computadores com bateria: só na tomada, e parar abaixo de 20%.
- Usa o pedido de energia do Windows (powerSaveBlocker do Electron), que some quando o app sai. Instâncias de teste nunca fazem esse pedido.
- Cada instância decide por si. Com a Sincronização, **Todos** envia o mesmo modo manual aos pareados conectados, e cada um responde; os gatilhos e as proteções ficam em cada computador. Cada computador mostra o estado dos outros.
- **Hora do Café** (pedido do proprietário em 30/11/2026): um atalho global esconde tudo do Manter acordado neste computador e o mesmo atalho mostra de novo. Escondido, somem o olho da barra de título, a guia e o atalho dele em Configurações, a parte dele no painel rápido e no menu da bandeja, a cor e a dica do ícone, os campos e selos dele nos perfis, e os perfis que só mexem nele; nenhum texto da janela cita o Manter acordado. O que estava ligado continua valendo, inclusive gatilhos, perfis e pedidos de pareados. O estado fica gravado e vale depois de reabrir. A guia do Manter acordado mostra a tecla e tem **Esconder agora**, que só funciona com uma tecla definida e aceita pelo Windows, porque só ela traz tudo de volta. É por computador: os pareados continuam vendo o estado.

## Teclado e mouse (DeskSwitch Input)

- Desligado por padrão. Em cada computador: **Desligado**, **Só receber** (outros computadores pareados usam este) ou **Enviar e receber** (o teclado e o mouse deste computador também vão para os outros). Só entre computadores pareados, pela conexão cifrada da Sincronização; cada computador diz aos pareados se recebe.
- Três caminhos, que podem conviver:
  - **Pelas telas:** uma tela da disposição deste computador cuja entrada confirmada tem o nome de um computador pareado leva a ele. O cursor aparece no outro computador na mesma tela física (pela chave do EDID), no mesmo ponto; se ele não vê essa tela, pela borda por onde o cursor entrou.
  - **Pelo lado:** o proprietário diz onde cada pareado fica (esquerda, direita, acima, abaixo); empurrar o cursor além dessa borda externa passa para ele, na mesma proporção da borda.
  - **Seguindo as telas:** quando nenhuma tela mostra mais este computador (por exemplo, um monitor que trocou de entrada sozinho), o primeiro toque no teclado ou no mouse vai para o computador que as telas mostram. Não segue se alguma tela estiver numa entrada confirmada sem nome.
- Quem recebe é dono do próprio cursor e devolve o controle quando o cursor sai pela borda por onde entrou. Se entrou por uma tela que os dois computadores veem, a borda é a dessa tela: sair dela por ali devolve na hora, mesmo que quem recebe tenha outra tela além dessa borda (na mesa, ali fica uma tela de quem envia), e o cursor reaparece ao lado dela, na mesma altura. Sem tela em comum, vale a borda externa da área de trabalho de quem recebe. Quem recebe guarda a posição do cursor da sessão em vez de relê-la do Windows a cada passo, para não perder os passos pequenos; se alguém mexer no mouse dele, a sessão continua de onde o cursor foi parar. Quem envia segura os eventos (nada chega aos próprios programas) e mantém o cursor parado onde saiu.
- O que estava apertado quando o envio começa é solto neste computador: a soltura de uma tecla ou botão que desceu antes passa para o Windows daqui e não vai para o outro, e a repetição dela não é enviada. Sem isso, o Windows continuaria achando a tecla apertada.
- O nome de uma entrada só a liga a um computador quando é o nome que ele tem na Sincronização (sem diferenciar maiúsculas). Cada entrada tem o seu nome, então dois notebooks em entradas diferentes do mesmo monitor não pedem troca de nome, e várias telas podem levar ao mesmo computador. Ao editar, teclas com o nome deste computador e dos pareados preenchem o campo; na lista, cada nome diz se é este computador, um pareado ou só uma etiqueta.
- Em Configurações, cada computador pareado diz por onde o cursor passa agora (a tela que o mostra) ou, quando não há caminho, o que falta: nenhuma entrada com o nome dele, a entrada com o nome dele não é a que o monitor mostra, ou o monitor saiu da área de trabalho do Windows ao trocar de entrada.
- Outro programa que compartilha teclado e mouse no mesmo computador (Mouse Without Borders do PowerToys, Synergy, Deskflow, Barrier, Input Leap, ShareMouse) intercepta e repete os mesmos eventos e atrapalha quando está ligado a outro computador. Com o Teclado e mouse ligado, o app procura esses programas pelo nome do executável (ao abrir a página, ao mudar o modo e a cada minuto) e avisa na página. Só avisa: não fecha nem altera o outro programa.
- Segurança e falhas: uma sessão por vez; se o outro não responde em 2 s, o controle volta; se a conexão cai, quem recebia solta as teclas e os botões que estavam apertados; `Ctrl+Alt+Shift+Home` (o atalho de trazer as telas) volta tudo, inclusive as telas, apertado em qualquer um dos dois computadores: quem envia recebe o cursor de volta, e quem recebe solta o que estava apertado e devolve o teclado e o mouse ao outro. O item da bandeja e o botão de Configurações fazem o mesmo. Não passa enquanto um botão do mouse está apertado.
- Correções de 01/12/2026, vindas da comparação com o Deskflow (só as ideias): (1) quem envia encerra a própria sessão quando bloqueia ou vai para uma tela protegida do Windows (Ctrl+Alt+Del, pedido de administrador), porque ali os ganchos não veem mais nada e a soltura de uma tecla ficaria perdida, presa no outro computador; (2) durante uma sessão, quem envia manda um sinal de vida a cada segundo e quem recebe responde; depois do primeiro sinal ouvido, 3,5 s sem nenhum encerram a sessão do lado que sentiu falta (quem recebe solta tudo; quem envia recebe o cursor de volta), em vez de esperar os 45 s da conexão. Um pareado de versão anterior, que não manda sinais, nunca é julgado por eles; (3) quem recebe não devolve o cursor enquanto um botão do mouse está apertado: o cursor para na borda até o botão ser solto, para um arrasto não ser largado no meio.
- Limites do Windows: o que é enviado não chega à tela de senha de um computador bloqueado, ao Ctrl+Alt+Del nem a pedidos e janelas de administrador do outro computador (o DeskSwitch roda sem privilégios). Nas telas protegidas (senha, Ctrl+Alt+Del, pedido de administrador) o Windows também deixa de dizer onde o cursor está, e é por aí que quem recebe percebe: devolve o teclado e o mouse na hora, dizendo o motivo, e recusa a entrada enquanto estiver numa delas. Quem envia põe o cursor de volta onde ele esperava, avisa perto do relógio (no máximo uma vez por minuto por computador), registra o motivo na página e só volta a tentar aquele computador depois de 2 s. A tela de bloqueio antes do clique ainda aceita o cursor (relato do proprietário em 01/12/2026). Digitar a senha pelo outro teclado exige o serviço opcional abaixo. Enviando, este computador conta como ausente para o Voltar ao computador.
- **Alcançar a tela de bloqueio** (opcional, desligado, pedido pelo proprietário em 01/12/2026): em quem recebe, a opção instala um serviço do Windows pequeno, em C#, que roda com a conta do sistema. É o caminho que o Windows prevê para isso e o mesmo de programas de acesso remoto. Regras:
  - Ligar pede a aprovação de um administrador (o aviso do Windows); recusada, nada muda e a página diz. A opção não tem configuração própria: ligada quer dizer serviço instalado, e o estado mostrado é o que o Windows informa (não instalado, ativo, parado, de versão anterior).
  - O serviço só age enquanto a sessão de quem ligou a opção está bloqueada: um ajudante nasce nessa sessão ao bloquear e sai ao desbloquear. Pedidos e janelas de administrador continuam fora de alcance, e ali o controle volta com aviso, como sem o serviço.
  - Nada escuta na rede. O ajudante atende um único canal local, aberto só àquele usuário e ao programa do DeskSwitch instalado, e aceita apenas registros de tamanho fixo de teclado e mouse, cada um conferido antes de ser tocado. Nenhum arquivo, caminho ou comando vem do lado do usuário.
  - Desligar remove o serviço sem pedir administrador: o app deixa um pedido no registro do usuário e o serviço se remove ao lê-lo. Se o serviço não responder, a remoção pede um administrador. Desinstalar o DeskSwitch deixa o mesmo pedido, e o serviço também se remove quando não encontra mais o aplicativo.
  - O serviço fica em Arquivos de Programas, onde só administradores gravam. Uma atualização do DeskSwitch não o troca sozinha: se a versão mudar, a página oferece atualizar, com novo pedido de administrador.
  - Sem assinatura de código por enquanto: o aviso do Windows mostra fornecedor desconhecido. O proprietário decidiu não usar no notebook corporativo.
- No editor de perfil, cada monitor mostra as próprias entradas (a lista que ele declarou e a última em que foi visto). As entradas manuais, que o monitor não declara, ficam atrás de **Outras entradas** e aparecem direto só quando o monitor não declarou nenhuma (pedido do proprietário em 01/12/2026).
- Instâncias de teste nunca instalam os hooks nem pressionam teclas na área de trabalho do proprietário: um substituto faz uma viagem com roteiro e outro só registra.

## Área de transferência (DeskSwitch Clipboard)

- Desligada por padrão. Em cada computador: **Desligada**, **Só receber** (as cópias dos computadores pareados vão para a área de transferência deste) ou **Enviar e receber** (o que se copia aqui também vai para eles). Só entre computadores pareados, pela conexão cifrada da Sincronização; cada computador diz aos pareados se recebe.
- Vão texto, HTML, RTF e imagens (PNG e bitmap do Windows), byte a byte, sem reprocessar. Arquivos ficam onde estão.
- Nunca saem do computador: cópias que o programa marca como privadas para o Windows (fora do histórico, da nuvem ou de ferramentas de área de transferência), como fazem os gerenciadores de senha; o que já estava copiado antes da conexão; uma cópia que passe de 24 MB compactada mesmo sem as imagens (as imagens saem primeiro).
- Uma cópia grande vai em partes pequenas, para não atrasar o teclado e o mouse na mesma conexão; uma cópia nova substitui a que ainda está a caminho. Quem envia só mostra **colocada** quando o outro computador confirma que a pôs na área de transferência; se não confirmar, mostra que não chegou.
- A leitura e a gravação ficam num processo próprio, para uma imagem grande não travar a janela. Instâncias de teste nunca leem nem gravam a área de transferência do proprietário.

## Fora do escopo

- Acesso remoto.
- Captura ou transmissão de tela.
- Compartilhamento e arrasto de arquivos entre computadores.
- Serviços em nuvem.

## Stack

Electron, electron-vite, React, TypeScript estrito, CSS puro e koffi.

APIs nativas: Dxva2.dll e user32.dll.

Distribuição com electron-builder, instalador NSIS por usuário e electron-updater. O canal de atualização é o GitHub Releases do repositório público rodrigokiller/deskswitch. Publicar exige pedido explícito do proprietário e passa por `npm run release`, que confirma antes de enviar. O app instalado procura atualização pouco depois de abrir e a cada quatro horas. Cada release leva também a pasta do app compactada e um manifesto com tamanho, SHA-512 e número de arquivos; o app baixa esse pacote, confere o tamanho e o SHA-512 e o extrai numa pasta ao lado da instalação enquanto roda, mostrando o progresso. Ao fechar ou em **Reiniciar e atualizar**, um script do PowerShell espera o app sair, troca as pastas, leva o que o instalador deixou na pasta (o desinstalador), atualiza a versão na lista de aplicativos do Windows e reabre o app. Se a pasta não puder ser trocada, a versão anterior volta a abrir; se qualquer etapa da preparação falhar, o instalador é baixado e roda em silêncio, como antes (decisão do proprietário em 30/11/2026). O i da barra de título e a versão na barra inferior abrem **Sobre** (o que o app faz, a atualização, o sistema, o autor, sanguanini.dev e o código no GitHub); a tecla ao lado procura na hora. Os links abrem no navegador pelo processo principal, que só conhece esses dois endereços. O build de desenvolvimento e as instâncias de teste não procuram atualizações.
