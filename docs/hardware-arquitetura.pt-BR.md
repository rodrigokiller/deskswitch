# DeskSwitch Hardware: arquitetura e protocolo

Versão 1, de 01/12/2026, aprovada pelo proprietário nessa data a partir do [estudo de viabilidade](hardware.pt-BR.md). Fica fechada até a placa chegar: o que mudar daqui em diante vem de medida na placa, e não de mais discussão no papel. Nada aqui está programado, nem no aplicativo nem na placa. Os tempos e tamanhos são valores de partida, a ajustar com a placa na mesa. O Teclado e mouse atual do aplicativo não muda até a implementação ser autorizada, numa etapa à parte.

## Decisões aprovadas

1. A disposição das telas e a decisão de quando o cursor passa ficam no DeskSwitch. O programa da placa é simples: encaminha teclado e mouse.
2. A placa pronta do DeskHop é a plataforma inicial.
3. Aplicativo e programa da placa em repositórios separados. O aplicativo é MIT. O programa da placa deriva do DeskHop e é GPL-3.0.
4. No aplicativo, os caminhos do teclado e do mouse são descritos pelo que sabem fazer (provedores por capacidade).
5. A conversa entre o aplicativo e a placa passa por uma interface HID própria, com uma lista fechada de comandos.
6. Área de transferência e arquivos não passam pela placa. Fica no roteiro, como opção futura (veja "Sem rede").
7. Sem o aplicativo, a placa continua funcionando por um acorde no teclado.
8. Um computador só entrega o teclado, nunca toma (regra 4 de segurança).
9. Uma placa só para começar. O programa original é gravado e medido antes de qualquer mudança no programa da placa.
10. O lado sem energia é um limite aceito na placa do DeskHop (veja "Um lado fica sem energia"), e não motivo para uma placa nossa agora.

## Palavras usadas aqui

- **Placa:** as duas metades (duas Raspberry Pi Pico) numa base. Cada metade liga a um computador.
- **Lado A e lado B:** os dois computadores, pelo nome que a placa dá a cada metade.
- **Lado ativo:** o computador que está recebendo o teclado e o mouse agora.
- **Lado com aplicativo:** um lado em que o DeskSwitch está aberto e conversando com a placa. O outro caso é **lado sem aplicativo**.
- **Acorde:** uma combinação de teclas que a própria placa entende, sem depender de computador nenhum.
- **Sincronização:** a ligação cifrada entre os DeskSwitch pela rede local, que já existe.

## Regras de segurança

Valem para o programa da placa e para o protocolo. Qualquer mudança nelas pede a aprovação do proprietário.

1. **Só o teclado e o mouse geram entrada.** A placa encaminha o que eles mandam, para um lado de cada vez. A única entrada que ela mesma cria é soltar as teclas e os botões apertados no lado que ficou para trás e, num lado sem aplicativo, pôr o cursor na borda de chegada.
2. **Nada do computador vira tecla, clique ou movimento.** Nenhuma mensagem do protocolo carrega isso.
3. **A placa não guarda nem repassa teclas.** Não há registro. O que foi digitado só vai, como USB comum, ao lado ativo. A versão de depuração, que escreve numa porta serial, nunca é distribuída.
4. **Um computador só entrega o teclado, nunca toma.** O comando de troca só é aceito vindo do lado ativo. Um programa no outro computador não consegue puxar o teclado no meio de uma senha. O caminho de volta, para quem está diante de um computador travado, é o acorde. Vale também para um atalho apertado no teclado do próprio notebook: ele não puxa para si o teclado que está na placa.
5. **Entre os dois computadores, pela placa, só atravessa estado da própria placa:** de que lado o teclado está, se a troca está travada e se há aplicativo e computador acordado do outro lado. Nenhum dado fornecido por um computador chega ao outro.
6. **Lista fechada de mensagens, de tamanho fixo.** O que não está na lista é descartado. Nada é repassado cru de uma metade à outra.
7. **O canal não é protegido por senha, e não precisa ser.** No Windows, qualquer programa do usuário consegue abrir essa interface. Por isso o canal é inofensivo por desenho: o pior que um programa mal-intencionado consegue é mandar o teclado embora do computador em que ele mesmo está, o que se percebe na hora e se desfaz com o acorde.

## Com rede e sem rede

O objetivo de longo prazo é o teclado e o mouse não dependerem da rede. Na primeira versão, o encaminhamento já não depende; o que ainda depende está na tabela.

| Função                                                      | Rede (como é hoje)                        | Placa com Sincronização                  | Só a placa, sem rede                            |
| ----------------------------------------------------------- | ----------------------------------------- | ---------------------------------------- | ----------------------------------------------- |
| Teclado e mouse                                             | Pela rede                                 | Pela placa                               | Pela placa                                      |
| Passagem pela borda, em qualquer disposição                 | Sim                                       | Sim                                      | Sim, cada aplicativo decide a saída do seu lado |
| Lugar do cursor na chegada                                  | Exato                                     | Exato, pela Sincronização                | Aproximado: o meio da borda de chegada          |
| Tela de bloqueio, BIOS, computador sem DeskSwitch           | Só com o serviço, e só a tela de bloqueio | Sim, pelo acorde                         | Sim, pelo acorde                                |
| Telas seguem o teclado                                      | Sim                                       | Sim, cada computador aplica o seu perfil | Sim                                             |
| Área de transferência                                       | Sim                                       | Sim, pela Sincronização                  | Não                                             |
| Trocar um monitor que só o outro computador alcança         | Sim                                       | Sim                                      | Não                                             |
| Manter acordado em todos, nomes e perfis entre computadores | Sim                                       | Sim                                      | Não                                             |
| Funciona sem rede local                                     | Não                                       | Em parte                                 | Sim, com os limites acima                       |

Por padrão, o aplicativo não pede para escolher um modo. O caminho da placa funciona com o que houver e diz, no estado dele, o que está limitado: "Sem Sincronização: o cursor entra no meio da borda".

**A borda de chegada, sem a Sincronização.** O aplicativo que recebe o teclado sabe que ele chegou, mas não por qual borda o cursor saiu do outro computador. Com uma só borda entre as telas dos dois, não há dúvida. Com mais de uma (quatro monitores com telas dos dois computadores intercaladas, por exemplo), ele não tem como saber. Ponto de partida: o cursor entra pelo meio da borda por onde saiu daquele computador da última vez. A borda certa em qualquer disposição, e o ponto exato, dependem da Sincronização ou do item "lugar do cursor pela placa" do roteiro abaixo.

**Provar a coluna "sem rede".** Não precisa de opção nova: a Sincronização é desligada por padrão e, desligada, o aplicativo não anuncia nem aceita conexão de outro computador. Os testes da placa são feitos também assim, e com a rede dos computadores desligada de verdade.

**Escolher o caminho (ideia do proprietário, no backlog).** O automático continua sendo o padrão. Mais adiante, o aplicativo pode deixar escolher, por par de computadores, por onde o teclado e o mouse vão: automático (a placa quando ela está ali, senão a rede), só a placa, ou só a rede. Serve para isolar um defeito e para quem não quer o teclado passando pela rede. São duas escolhas separadas, e a segunda já existe: o caminho do teclado e do mouse, e a Sincronização ligada ou desligada. "Exclusivamente USB" é a placa com a Sincronização desligada. Não é um transporte da Sincronização: pela regra 5, nada dela passa pela placa, então nesse uso não há área de transferência nem estados entre os computadores, e a tela tem de dizer isso.

Roteiro, sem data: levar pela placa o que hoje depende da rede, cada item como uma opção própria, desligada até ser ligada no aplicativo. A ordem natural é o lugar do cursor (dois números por passagem), depois estados, e por último a área de transferência, que é o item que mais pesa na regra 5 e que só entra com um desenho e uma revisão de segurança próprios.

## A placa

### O que ela sabe

| Estado                        | Valores                                      | Quem muda                                                                        |
| ----------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------- |
| Lado ativo                    | A ou B                                       | O aplicativo do lado ativo, o acorde, ou a própria placa num lado sem aplicativo |
| Contador de trocas            | Sobe um a cada troca                         | A placa                                                                          |
| Marca de partida              | Um número sorteado cada vez que a placa liga | A placa                                                                          |
| Trava                         | Ligada ou desligada                          | O aplicativo do lado ativo, ou o acorde                                          |
| Aplicativo presente, por lado | Sim ou não                                   | O aplicativo, enquanto dá sinal de vida                                          |
| Ligação entre as metades      | Em pé ou caída                               | A placa                                                                          |
| Teclado e mouse               | Ligados ou não                               | A placa                                                                          |
| Computador de cada lado       | Acordado, suspenso ou ausente                | A placa, pelo USB                                                                |

### Como ela se comporta

- **Lado com aplicativo:** a placa não troca sozinha. Entrega o mouse como movimento, que é o que jogos esperam e o que não fica preso à tela principal do Windows. Troca quando o aplicativo desse lado manda, ou pelo acorde.
- **Lado sem aplicativo:** vale o comportamento do DeskHop original, com o que estiver guardado na configuração dela (uma borda da tela principal, se ligada) e o acorde. A exceção é o item seguinte.
- **O aplicativo some** (travou, foi encerrado à força, o computador bloqueou sem o serviço): depois de 3 segundos sem sinal de vida, aquele lado passa a ser um lado sem aplicativo, mas **o silêncio nunca liga a troca pela borda**. A placa continua entregando o mouse como movimento e só troca pelo acorde, até o aplicativo voltar ou a placa religar. É o que impede uma troca sozinha no meio de um jogo quando o aplicativo trava. Um lado que não teve aplicativo desde que a placa ligou usa a configuração guardada nela. Quando o aplicativo volta, ele se apresenta de novo.
- **A placa religa:** sorteia outra marca de partida e começa sem aplicativo dos dois lados. O lado ativo ao ligar é o que estiver guardado nela. Os aplicativos percebem a marca nova e se apresentam de novo.
- **Um lado fica sem energia** (computador desligado, cabo tirado, notebook levado embora): cada metade é alimentada pelo seu computador, então a metade daquele lado apaga, junto com o aparelho ligado nela. O teclado entra por uma metade e o mouse pela outra: sem o computador do lado do mouse, o mouse para. É assim no DeskHop original, e não é defeito da placa. Contornos conhecidos: ligar o cabo daquela metade a outra porta USB com energia (do outro computador ou de um carregador), ou pôr teclado e mouse num hub na metade que ficou. A metade que ficou recusa a troca, com o motivo, e avisa o aplicativo dela. O proprietário aceitou esse limite em 01/12/2026: o desktop fica sempre ligado e, ao levar o notebook, o cabo daquela metade passa para uma porta USB livre do desktop. Falta provar na placa.
- **A ligação entre as metades cai com os dois lados ligados:** a troca é recusada, com o motivo, e as duas metades avisam os seus aplicativos.
- **O outro computador está suspenso ou desligado:** a troca mandada pelo aplicativo é recusada, com o motivo, em vez de levar o teclado para um computador que não responde. O acorde continua valendo, para quem quer acordá-lo pelo teclado.

## Protocolo de controle

### Transporte

Uma interface HID própria (página de uso do fabricante), presente o tempo todo, separada das do teclado e do mouse. Uma mensagem por relatório, de tamanho fixo de 32 bytes. Sem fragmentação: nenhuma mensagem precisa de mais.

Cada mensagem leva uma soma de conferência. Docks e hubs perdem relatórios e trocam bits (o DeskHopPlus registrou isso): uma mensagem com a soma errada é descartada e contada, e quem pediu repete. A placa conta também o que recusou e o que não coube na fila, e esses contadores fazem parte do Estado, para um problema aparecer em vez de sumir.

Toda mensagem começa com o tipo e um número de pedido. A resposta repete o número do pedido. As mensagens que a placa manda por conta própria levam o número zero.

### Mensagens

| Sentido               | Mensagem              | Leva                                                                                              | Resposta                         |
| --------------------- | --------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------- |
| Aplicativo para placa | Apresentação          | Versão do protocolo que o aplicativo fala                                                         | Apresentação da placa            |
| Placa para aplicativo | Apresentação da placa | Versão do protocolo, versão do programa, o que ela sabe fazer, marca de partida, qual lado é este |                                  |
| Aplicativo para placa | Estado?               | Nada                                                                                              | Estado                           |
| Aplicativo para placa | Sinal de vida         | "Este lado tem aplicativo"                                                                        | Nenhuma, a não ser que algo mude |
| Aplicativo para placa | Selecionar lado       | O destino (A ou B), a marca de partida e o contador de trocas que o aplicativo viu por último     | Estado, ou Recusa                |
| Aplicativo para placa | Trava                 | Ligar ou desligar, e a marca de partida                                                           | Estado, ou Recusa                |
| Placa para aplicativo | Estado                | Tudo da tabela "O que ela sabe", e o motivo da última troca (aplicativo, acorde, borda, partida)  |                                  |
| Placa para aplicativo | Recusa                | O motivo, e o Estado atual                                                                        |                                  |

Motivos de recusa: não é o lado ativo, travada, contador desatualizado, marca de partida de antes de a placa religar, ligação caída, outro computador suspenso ou ausente, mensagem desconhecida, versão não atendida.

### Comandos explícitos e repetidos

- **O destino é sempre dito: A ou B.** Não existe "troque". Selecionar o lado que já está ativo não faz nada e responde o Estado.
- **Todo pedido de troca diz em que contador se baseia.** Se o contador da placa já é outro, o pedido é de uma situação que não existe mais (um pedido atrasado ou repetido depois de o cursor ter ido e voltado) e é recusado, com o Estado atual. Isso é o que impede uma repetição de virar uma segunda troca.
- **Todo pedido que muda algo diz também a marca de partida.** Se a placa religou, a marca dela é outra, e um pedido feito antes disso é recusado, mesmo que o contador coincida. O aplicativo se apresenta de novo e lê o Estado antes de pedir qualquer coisa.
- **O aplicativo só considera a troca feita ao receber o Estado com o lado novo e o contador novo.** Sem resposta em 150 milissegundos, repete o mesmo pedido, no máximo duas vezes; por ser o mesmo pedido, repetir não faz mal. Sem resposta depois disso, o cursor fica onde está e o aplicativo diz que a placa não respondeu.
- **Sem confirmação, o aplicativo não supõe.** A troca pode ter acontecido e só a resposta ter se perdido. Depois de um pedido sem resposta, o aplicativo não decide mais nada (nem outra troca, nem as telas) até ler o Estado da placa. O Estado que a placa manda vale sempre mais do que o que o aplicativo supõe.

### Versão

A apresentação leva dois números: o principal e o secundário. Principal diferente: o aplicativo trata a placa como um DeskHop original (só sabe que ela está ali) e diz que o programa da placa é de outra versão. Secundário diferente: usam o que os dois conhecem. A placa responde "mensagem desconhecida" ao que não conhece, em vez de se calar.

Um DeskHop com o programa original não tem essa interface. O aplicativo o reconhece pelo número USB dele, como já faz desde a 0.39.0, e o trata como um caminho que só encaminha.

### Tempos de partida

| O quê                             | Valor                              |
| --------------------------------- | ---------------------------------- |
| Sinal de vida do aplicativo       | A cada 1 segundo                   |
| Lado passa a "sem aplicativo"     | 3 segundos sem sinal               |
| Espera pela resposta de uma troca | 150 milissegundos, duas repetições |
| Estado por conta própria          | Na hora de qualquer mudança        |

## Passo a passo dos casos

**O cursor passa de A para B.** O aplicativo de A vê o cursor empurrar a borda de uma tela que mostra B. Manda "selecionar B, baseado no contador 41". A placa solta o que estava apertado em A, passa a encaminhar para B, sobe o contador para 42 e manda o Estado às duas metades. O aplicativo de B recebe o Estado e põe o cursor no lugar: o ponto exato vem pela Sincronização, e sem ela é o meio da borda.

**O cursor volta.** O mesmo, com os papéis trocados: quem decide a saída de B é o aplicativo de B.

**O pedido se perde.** O aplicativo repete o mesmo pedido. Se o primeiro tinha chegado, a repetição encontra B já ativo e o contador em 42: não troca de novo, e a resposta traz o Estado.

**O acorde.** A placa troca sozinha, sobe o contador e avisa as duas metades, com o motivo "acorde". Os aplicativos acompanham: as telas seguem, se você quiser.

**O aplicativo de B não está aberto.** A placa trata B como lado sem aplicativo: põe o cursor na borda de chegada, e a volta é pelo acorde ou pela borda da tela principal.

**A troca acontece e as respostas se perdem.** O aplicativo de A diz que a placa não respondeu e pergunta o Estado. A resposta mostra B ativo: ele passa a tratar o teclado como entregue. O aplicativo de B já tinha recebido o Estado por conta própria.

**A placa religa no meio do uso.** Os aplicativos veem a marca de partida nova, se apresentam de novo e leem o Estado antes de qualquer pedido. Um pedido que estava a caminho leva a marca antiga e é recusado.

**O aplicativo trava no meio de um jogo.** Depois de 3 segundos a placa trata aquele lado como sem aplicativo, mas não liga a troca pela borda: o mouse continua como movimento e o teclado fica onde está. Só o acorde troca.

**O computador de B está suspenso.** O pedido é recusado com esse motivo. O aplicativo de A mostra por que o cursor não passou.

## Modo de jogo

Duas travas, que se somam:

- **No aplicativo:** uma tecla (e um botão no painel rápido) que desliga a passagem pela borda neste computador. É o que evita a troca sem querer ao encostar o mouse na borda durante um jogo. Mais adiante, pode ligar sozinho quando um jogo em tela cheia está na frente; isso fica como opção, desligada.
- **Na placa:** a Trava do protocolo. Com ela ligada, o pedido de troca de qualquer aplicativo é recusado, a placa não troca pela borda e o acorde de troca também não vale, como no DeskHop original. Ela é desligada por onde foi ligada: pelo acorde da trava, ou pelo aplicativo do lado ativo. Serve para quem quer garantia mesmo com o aplicativo fechado.

Num lado com aplicativo o mouse já chega como movimento puro, sem a placa mexer nele. Não há um "modo relativo" a ligar para jogar.

## No aplicativo: provedores por capacidade

Hoje, em **Configurações → Teclado e mouse**, há três caminhos lado a lado: Rede, Switch USB e DeskHop. A proposta descreve cada caminho pelo que ele sabe fazer, e o resto do aplicativo pergunta pela capacidade.

| Capacidade       | O que significa                             | Rede          | Switch USB    | DeskHop original | Placa com o nosso programa  |
| ---------------- | ------------------------------------------- | ------------- | ------------- | ---------------- | --------------------------- |
| Encaminhar       | Leva teclado e mouse ao outro computador    | Sim           | Não se aplica | Sim              | Sim                         |
| Comutação física | Os aparelhos mudam de computador de verdade | Não           | Sim           | Não              | Não                         |
| Perceber         | Avisa quando o teclado chega ou sai daqui   | Sim           | Sim           | Não              | Sim                         |
| Responder        | Diz de que lado o teclado está              | Sim           | Deduzido      | Não              | Sim                         |
| Selecionar       | Aceita "vá para o lado tal"                 | Sim           | Não           | Não              | Sim, a partir do lado ativo |
| Travar           | Aceita "não troque"                         | Sim           | Não           | Só pelo acorde   | Sim                         |
| Tela de bloqueio | Funciona nela                               | Com o serviço | Sim           | Sim              | Sim                         |

Regras de convivência:

- **Um só caminho encaminha por vez** entre dois computadores. Com a placa encaminhando, a Rede não envia teclado e mouse para aquele computador (cada tecla chegaria em dobro). A Sincronização continua, para o resto.
- **A decisão de passar é uma só.** O cálculo de bordas e telas que hoje alimenta a Rede passa a alimentar o caminho que estiver encaminhando: "enviar pela rede" ou "selecionar o lado na placa".
- **As telas seguem qualquer caminho que saiba Perceber.** O que hoje é **Seguir o switch USB** vale para a placa também.
- **O outro lado da placa precisa de um nome.** Uma vez, o aplicativo pergunta qual computador está na outra metade, com os mesmos nomes usados em **Computadores por entrada**.

O que muda na tela, quando chegar a hora (com prévia para aprovar antes, como sempre): o cartão **DeskHop** de Teclado e mouse passa a mostrar o lado ativo, se a troca está travada e por onde cada coisa está indo agora (teclado e mouse pela placa; lugar do cursor pela Sincronização, ou aproximado sem ela). Na primeira versão não há seletor: a escolha do caminho fica no backlog (veja "Com rede e sem rede").

O que não muda agora: nada. O código do Teclado e mouse fica como está até a implementação ser autorizada.

## Qualidade dos periféricos: o que testar

Antes de mexer no programa da placa, tudo isto é medido com o programa original, para saber o ponto de partida. Depois, de novo com o nosso, e nada pode piorar.

| O quê                    | Como                                                                                                                                                                             | Passa se                                                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Taxa de leitura do mouse | Um medidor de taxa, direto no computador e pela placa, nos dois lados                                                                                                            | A taxa pela placa é a do mouse direto, até 1000 por segundo                                                                                                                                   |
| Atraso                   | Um terceiro chip faz de teclado e marca o instante; um analisador mede a chegada do outro lado. Milhares de eventos: média, máximo, percentil 99 e a regularidade dos intervalos | A média acrescentada fica abaixo de 2 milissegundos e não há picos que se sintam no jogo. Os cortes do máximo e do percentil 99 são fixados depois da primeira medida com o programa original |
| Teclas simultâneas       | Um testador de teclado, apertando mais de 6 teclas                                                                                                                               | Registra o que o teclado registra direto. O original entrega 6: aqui é esperado falhar, e vira trabalho nosso                                                                                 |
| Receptores sem fio       | O seu (Keychron Link, do mouse), ligado direto na placa, e o mouse pelo cabo, para comparar                                                                                      | Sem atraso nem engasgo, nos dois lados                                                                                                                                                        |
| Botões extras do mouse   | Os dois laterais e o que mais o seu mouse tiver                                                                                                                                  | Chegam todos, com a mesma função                                                                                                                                                              |
| Roda de rolagem          | Rolagem normal e, se o mouse tiver, a de alta precisão                                                                                                                           | Igual ao mouse direto                                                                                                                                                                         |
| Suspender e acordar      | Suspender cada computador e acordar pelo teclado; suspender com o teclado no outro lado                                                                                          | O teclado volta sem tirar e pôr o cabo, e nenhuma tecla fica presa                                                                                                                            |
| Tela de bloqueio e BIOS  | Digitar a senha e entrar na BIOS pelo teclado na placa                                                                                                                           | Funciona nos dois lados                                                                                                                                                                       |
| Troca                    | Mil trocas seguidas pelo aplicativo, com teclas apertadas                                                                                                                        | Nenhuma tecla presa, nenhum contador pulado, nenhuma troca dobrada                                                                                                                            |
| Falhas                   | Fechar o aplicativo, travá-lo no meio de um jogo, tirar a energia de um lado, tirar o cabo no meio                                                                               | A placa cai para o modo sem aplicativo, o acorde funciona e nenhuma troca acontece sozinha                                                                                                    |
| Sem rede                 | A Sincronização desligada nos dois computadores, e depois a rede deles desligada                                                                                                 | Vale por inteiro a coluna "Só a placa, sem rede"                                                                                                                                              |
| Um lado sem energia      | Tirar o notebook; ligar o cabo daquela metade numa porta livre do desktop, e depois num carregador; repetir com teclado e mouse num hub                                          | O desktop continua com o teclado e o mouse                                                                                                                                                    |

O que o código e as queixas abertas do DeskHop já mostram, antes de qualquer medida:

- **Teclado:** sai com 6 teclas por vez; as demais são descartadas. Deve falhar no ponto de partida, e entra como trabalho nosso na placa.
- **Roda e botões:** o mouse sai com 8 botões e roda comum, sem a de alta precisão. Botões que dependem do programa do fabricante não passam, e o programa do fabricante (o que ajusta DPI e luzes) não enxerga o mouse através da placa: para configurar, liga-se o mouse direto no computador.
- **Taxa de leitura:** o teto é 1000 por segundo, e é do chip, não do programa. Um mouse de 2000, 4000 ou 8000 leituras por segundo funciona, a 1000.
- **Receptores sem fio:** alguns se anunciam à placa com intervalo de 10 milissegundos e caem para perto de 100 leituras por segundo, com atraso visível. Há queixa aberta com o Logitech Lightspeed e uma correção proposta, ainda não aceita no DeskHop; num programa nosso ela pode entrar.
- **BIOS:** o teclado funciona a partir da versão 0.80 do DeskHop; o mouse, ainda não.

Como você não quer perder qualidade em jogos, o que falhar aqui vira trabalho nosso na placa, e não limite aceito. A exceção é o teto de 1000 leituras por segundo, que só uma placa com outro chip resolveria.

### Os aparelhos do proprietário

Lidos no desktop em 01/12/2026, pela lista de aparelhos USB do Windows, e conferidos contra as queixas públicas do DeskHop no mesmo dia.

- **Teclado: Keychron Q5 Pro, pelo cabo.** Nas queixas, teclados Keychron pelo cabo funcionam. Ele se apresenta também com teclas de mídia, que é por onde sai o botão giratório, se o seu tiver. Pelo Bluetooth ele não passa pela placa: tem de ficar no cabo. O programa de ajustes da Keychron não enxerga o teclado através da placa.
- **Mouse: pelo receptor de 2,4 GHz Keychron Link.** O receptor não diz o modelo do mouse. Hoje ele está atrás de um hub; na placa, vai direto na porta dela.
- **O que as queixas dizem dos receptores da Keychron:** deixaram de funcionar e voltaram em versões diferentes do DeskHop (queixas 211, 322 e 324, fechadas com a versão 0.80, que refez a leitura desses aparelhos). Uma continua aberta (343): com outro teclado da marca, pelo receptor, a terceira tecla segurada não chega. Um receptor Keychron de 8000 leituras por segundo aparece funcionando (queixa 363), a 1000. Nenhuma cita o Q5 Pro nem este receptor.
- **O que isso muda no primeiro teste:** gravar a versão 0.80 ou mais nova; provar primeiro o teclado pelo cabo, depois o mouse pelo receptor, e ter o cabo do mouse à mão como plano B.

## Como o programa da placa é testado

O DeskHopPlus mostra um jeito que funciona, e é o que proponho seguir:

- **A lógica fica separada do USB.** O que decide (lado ativo, contador, trava, sinais de vida, recusas) é código puro, que recebe a hora como um dado e não chama nada da placa. Esse código roda num computador comum, sem placa.
- **Testes no computador, a cada mudança.** Os casos da seção "Passo a passo" viram testes: pedido repetido, pedido atrasado, aplicativo que some, placa que religa, ligação caída. Rodam sozinhos a cada envio de código, em Windows e Linux.
- **Os mesmos exemplos dos dois lados.** Um arquivo com mensagens de exemplo, byte a byte, e o que cada uma significa. O programa da placa e o aplicativo são testados contra o mesmo arquivo, para os dois nunca divergirem sobre o protocolo.
- **Na placa de verdade, um roteiro manual.** A tabela de qualidade dos periféricos é refeita à mão a cada versão, com o resultado anotado. Um teste automático com a placa ligada fica para depois.

## O que o DeskHopPlus ensina

Lido no código dele em 01/12/2026. É GPL-3.0: as ideias servem ao aplicativo, e código dele só poderia entrar no programa da placa.

O que vale seguir:

- A interface de controle é uma interface própria, e não dividida com o teclado.
- Ao receber uma mensagem, a placa só copia e sai; o trabalho é feito depois, num lugar só. Filas pequenas e de tamanho fixo: cheia, recusa a mensagem nova e conta.
- Quem decide que o outro sumiu é o tempo, dos dois lados, e não uma mensagem de despedida. Os tempos dele são os mesmos que adotei: sinal a cada 1 segundo, ausente depois de 3.
- Toda troca de lado passa por um único ponto do programa, que solta as teclas apertadas e avisa a chegada. O nosso comando de selecionar entra por esse mesmo ponto.
- No Windows, o programa dele acha a interface pela lista de aparelhos, abre para leitura e escrita sem bloquear, aumenta a fila de entrada (a padrão, de 32, transborda calada) e, além de ouvir o aviso de aparelho novo, procura de novo a cada segundo. Depois de pôr o cursor, lê a posição de volta, porque o Windows às vezes diz que pôs e não pôs.
- Nas telas protegidas do Windows (senha, pedido de administrador) ele desiste de pôr o cursor, em vez de insistir. O DeskSwitch já trata essas telas assim.

O que não vamos fazer:

- Área de transferência e arquivos pela placa, e o repasse de mensagens fechadas de uma metade à outra.
- Dado vindo do computador mexendo na entrada: nele, a posição informada pelo programa reposiciona o ponteiro da placa, e o aviso de suspensão pode fazer a outra metade apertar a tecla de dormir.
- O pareamento com chaves. Ele precisa disso porque leva conteúdo de um computador ao outro; o nosso canal não leva segredo nem dado de ninguém.

Onde o nosso desenho difere, e por quê:

- Nele, quem decide a passagem é a placa, com uma disposição fixa guardada nela e editada numa página que reinicia a placa. Sem o programa no computador ela imita a conta do ponteiro do Windows, o que falha com a precisão do ponteiro ligada e com monitores de tamanhos diferentes. No nosso, quem decide é o aplicativo, que sabe a posição de verdade.
- Nele não há comando para escolher o lado, nem marca de partida ou contador de trocas. Essas três peças são novas no nosso protocolo e ninguém as provou numa placa ainda.

## Voltar ao programa original

É uma exigência do projeto: a placa tem de voltar ao DeskHop original a qualquer momento.

Por que isso é garantido: o modo de gravação das Pico fica numa memória que programa nenhum consegue apagar. Um programa nosso com defeito não inutiliza a placa. A documentação da Raspberry Pi e a do DeskHop dizem o mesmo.

O roteiro, que é o mesmo da primeira gravação (a placa da Elecrow chega sem programa):

1. Baixar o arquivo `deskhop.uf2` da versão desejada na página de versões do DeskHop. O mesmo arquivo serve às duas metades.
2. Abrir a tampa da caixa (ela é de encaixe, e os botões ficam embaixo dela).
3. Para cada uma das duas Pico: com o cabo já ligado no computador, segurar o botão **BOOTSEL** da Pico e só então ligar o cabo nela. Ela aparece como um disco. Copiar o arquivo para esse disco e tirar o cabo.
4. Ligar as duas metades aos computadores. As luzes piscam duas vezes quando um teclado ou mouse é ligado.

Para apagar tudo antes, inclusive ajustes guardados, existe um arquivo da própria Raspberry Pi (`nuke_universal.uf2`), copiado do mesmo jeito. Para apagar só os ajustes do DeskHop, o acorde `Shift direito + F12 + D`.

O que o nosso projeto acrescenta:

- O repositório da placa guarda, a cada versão nossa, o arquivo original do DeskHop usado como base, com a soma de conferência.
- Um acorde que leva a Pico ao modo de gravação sem abrir a caixa (o código do DeskHop já tem um, não documentado) é mantido e testado.
- O roteiro de volta, com fotos, é testado na sua placa antes de qualquer programa nosso ser publicado.

## Os acordes do DeskHop original

São o ponto de partida; quais ficam no nosso programa é uma decisão em aberto.

| Acorde                                    | O que faz                                              |
| ----------------------------------------- | ------------------------------------------------------ |
| `Ctrl esquerdo + Caps Lock`               | Troca de lado                                          |
| `Ctrl direito + K`                        | Trava e destrava a troca pelo mouse                    |
| `Ctrl direito + L`                        | Bloqueia os dois computadores                          |
| `Ctrl esquerdo + Shift direito + G`       | Modo de jogo: preso ao lado atual, mouse por movimento |
| `Ctrl direito + Alt direito`              | Mouse lento                                            |
| `Ctrl esquerdo + Shift direito + S` e `X` | Liga e desliga o protetor de tela da placa             |
| `Ctrl esquerdo + Shift direito + C + O`   | Modo de configuração e de atualização                  |
| `Shift direito + F12 + D`                 | Apaga os ajustes                                       |

## Licenças e repositórios

- **Aplicativo (este repositório):** MIT.
- **Programa da placa (repositório a criar):** GPL-3.0, porque deriva do DeskHop. Um programa escrito do zero poderia ser MIT, mas seria refazer o que o DeskHop já resolveu com teclados e mouses de muitas marcas.
- **Descrição do protocolo:** escrita por nós, em MIT, para o aplicativo usar sem copiar nada do DeskHop nem do DeskHopPlus.
- **Arquivos da placa:** enquanto for a placa do DeskHop, são os deles (GPL-3.0). Uma placa nossa escolhe a licença na hora.
- O aplicativo não inclui o arquivo do programa da placa no instalador. Quem quiser gravar baixa do repositório da placa.

## Uso em equipamento corporativo

Ligar a placa a um computador de uma organização, ou instalar o DeskSwitch nele, depende de autorização dessa organização. Um aparelho que se apresenta como teclado é o tipo de coisa que essas políticas examinam. Num lado sem aplicativo a placa se comporta como um teclado e um mouse comuns; mesmo assim a decisão é da organização.

## Roteiro

Cada etapa só começa com o sim do proprietário.

1. **Comprar a placa** e ter na mesa o que ela precisa (veja "O que comprar").
2. **Medir o ponto de partida** com o programa original: a tabela de testes acima. Nenhuma mudança no programa da placa antes disso. A primeira pergunta é se dá para esquecer que a placa está entre o mouse e o computador.
3. **Criar o repositório da placa** a partir do DeskHop original, e publicar a descrição do protocolo.
4. **Primeira entrega:** a interface nova só com Apresentação, Estado e Sinal de vida. No aplicativo, o caminho da placa passa a Perceber e Responder: as telas seguem a placa.
5. **Segunda entrega:** Selecionar e Trava. No aplicativo, a passagem pela borda manda a placa.
6. **Terceira entrega:** teclas simultâneas além de 6 e o que mais os testes mostrarem.
7. **Depois:** o que hoje depende da rede, item por item, e a decisão sobre uma placa nossa.

## O que comprar

Consultado na página da Elecrow em 01/12/2026. Preços em dólar, sem frete e sem imposto.

| Opção                                              | Preço | O que é                               |
| -------------------------------------------------- | ----- | ------------------------------------- |
| Single PCB V1.0 ou V1.1                            | 1,95  | Só a base, sem peça nenhuma           |
| Single PCB V1.1+3D Case                            | 7,95  | A base nua e a caixa                  |
| Single Assembled Board                             | 18,95 | Montada, sem caixa                    |
| **Single Assembled Board+Case** (SKU COP00102D003) | 24,95 | Montada, com a caixa. É a opção certa |

O que vem na opção montada com caixa, pela página e pelas fotos dela: a base na versão 1.1, já montada, com as duas Raspberry Pi Pico soldadas, e a caixa impressa, de encaixe, sem parafusos. Não vêm cabos. O programa não vem gravado: o DeskHop avisa disso, e compradores confirmam.

O que mais ter na mesa:

- **Dois cabos micro-USB para USB-A, de dados** (cabo só de carga não serve), um para cada computador.
- **Uma chave de fenda pequena**, para abrir a tampa na hora de gravar.
- Um teclado e um mouse **com fio** para a primeira prova, antes dos receptores sem fio.
- O Chrome ou outro navegador da mesma família, para a página de ajustes do DeskHop.

Opcional, e não precisa ser agora:

- **Uma segunda placa.** Decidido em 01/12/2026: por enquanto, uma só. A placa de desenvolvimento é a de uso, e a volta ao programa original é pelo BOOTSEL. Uma segunda entra se passarmos a ter testes automáticos com a placa ligada, ou como reserva (as Pico vêm soldadas).
- **Um hub USB simples**, para o caso de um dos computadores ficar desligado (veja "Um lado fica sem energia").
- **Uma Raspberry Pi Pico avulsa**, para o teste de atraso, mais adiante.

Envio e imposto: a Elecrow oferece correio registrado (7 a 25 dias, segundo ela) e expresso (3 a 5 dias úteis), e o imposto de importação não está no preço. As regras brasileiras mudaram em 2026; confira o valor final na hora de fechar a compra.

Não conferido: se as unidades enviadas hoje são iguais às das fotos, e as condições de envio para o Brasil.

## Em aberto

- Se a interface de controle abre para um programa comum no Windows sem atrapalhar o teclado e o mouse da mesma placa (o DeskHopPlus funciona assim; falta ver com o nosso).
- O número USB do nosso programa. Projetos abertos conseguem um de graça, por pedido público; até lá, só em desenvolvimento.
- O acorde de cada ação, e se os do DeskHop original são mantidos. Decide-se depois de alguns dias de uso do programa original.
- O lado ativo ao ligar a placa: o último usado, ou sempre o mesmo.
- A borda de chegada sem a Sincronização, quando há mais de uma borda entre as telas dos dois computadores (veja "Com rede e sem rede").
- Se fechar o aplicativo de propósito avisa a placa e devolve aquele lado à configuração guardada nela, ao contrário do silêncio de um travamento.
- Uma solução elétrica para o lado sem energia que mantenha o isolamento entre os computadores. Só numa placa nossa; está entre os motivos dela no backlog.
- Se o aplicativo acorda o outro computador ao mandar o teclado para lá.
