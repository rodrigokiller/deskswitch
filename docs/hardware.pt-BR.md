# DeskSwitch Hardware: estudo de viabilidade

Estudo de 01/12/2026. Nada aqui foi comprado, gravado numa placa ou programado. É pesquisa em páginas e código públicos, para decidir o caminho antes de gastar. O que não pôde ser conferido está marcado no fim.

## Resumo

- **A placa do DeskHop serve para começar.** Com o programa original ela já leva teclado e mouse por USB para dois computadores, sem rede. O que falta para o DeskSwitch (saber de que lado o teclado está e mandar trocar) é mudança só no programa da placa, sem mexer na placa.
- **Já existe quem fez parte disso na mesma placa.** O projeto [deskhopplus](https://github.com/myn/deskhopplus) parte do DeskHop e acrescenta um canal por USB entre a placa e um programa no computador, e disposições em duas dimensões, com a placa sem alteração. Pelos documentos dele, a placa avisa quando o teclado chega, mas o computador não manda trocar de lado. Ele também leva área de transferência e arquivos pela placa, o que nós não queremos. Serve de prova de que o canal cabe na placa, não de base pronta.
- **A disposição dos monitores deve ficar no aplicativo, e não na placa.** O DeskSwitch já sabe onde está o cursor e qual tela mostra qual computador. A placa só precisa obedecer "troque de lado agora". Isso é diferente do que o texto de partida pedia, e é a recomendação mais importante deste estudo (veja "Onde o texto de partida muda").
- **A placa fica com duas regras duras:** nunca guarda teclas, e nunca aceita do computador nada que vire tecla. O único dado que atravessa de um computador ao outro pela placa é de que lado o teclado está.
- **Uma placa serve a dois computadores.** Para três, é outra placa, ou duas em cascata, o que ninguém testou.
- **Placa própria só se a do DeskHop não bastar.** As peças custam perto de 10 euros por unidade; o trabalho está no desenho, na montagem e nos testes.

## O que a placa do DeskHop é

Duas Raspberry Pi Pico numa base. Cada Pico liga por micro-USB a um computador, que também a alimenta. Em cada uma há uma porta USB-A: numa vai o teclado, na outra o mouse. As duas conversam por um fio serial que passa por um isolador, de modo que os dois computadores não ficam ligados eletricamente.

| Assunto               | O que foi achado                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Licença               | GPL-3.0, no programa e nos arquivos da placa                                                                                                                                          |
| Versão lida           | 0.80 do programa; placas v1.0 e v1.1 (a v1.1 tem proteção contra descarga nas portas)                                                                                                 |
| O que o computador vê | Um teclado e dois mouses USB comuns (um por posição absoluta, um por movimento). Nada mais                                                                                            |
| Canal de configuração | Só depois de um acorde no teclado (Ctrl esquerdo + Shift direito + C + O): a placa muda de identidade, aparece um disco com uma página de ajustes e ela aceita comandos por 5 minutos |
| Saber o lado ativo    | Em uso normal, o computador não tem como perguntar. O autor diz que é de propósito: nenhuma comunicação vinda dos computadores                                                        |
| Mandar trocar de lado | Não existe comando, em modo nenhum                                                                                                                                                    |
| Vários monitores      | Modelo de uma linha só: telas lado a lado, o outro computador à esquerda ou à direita. O próprio projeto chama de experimental                                                        |
| Windows               | Fora da tela principal, o mouse por posição absoluta não funciona; a placa cai para o mouse por movimento                                                                             |
| Peças (v1.1)          | 11,22 euros: duas Pico, um isolador ISO7721, dois conectores USB-A, proteção e miudezas                                                                                               |
| Gravar o programa     | Arrastar um arquivo para cada Pico na primeira vez. Depois, uma atualiza a outra                                                                                                      |

Limites que importam no dia a dia, segundo o próprio projeto e as queixas abertas nele:

- Saem no máximo 6 teclas ao mesmo tempo, mesmo que o teclado mande mais.
- Receptores sem fio da Logitech já deram atraso; há correção conhecida.
- Teclado com botão giratório e roda de rolagem de alta precisão não são atendidos por inteiro.
- Hubs USB entre o teclado e a placa funcionam, com queixas abertas.
- O chip das Pico pode travar atrás de alguns hubs e docks rápidos, até o USB ser reiniciado.
- Os dois computadores precisam alimentar a placa. Acordar um computador pelo teclado não foi testado.

## Onde o texto de partida muda

O texto de partida (o que você gerou no ChatGPT) está de acordo com o que já decidimos em quase tudo: DeskHop como ponto de partida, compatibilidade com o DeskHop original, pesquisa antes de comprar, e não mexer no Teclado e mouse atual antes de aprovar a arquitetura. Estes pontos eu mudaria ou acrescentaria:

1. **"O firmware deve trabalhar com a topologia dinâmica dos monitores."** Recomendo o contrário: a topologia fica no aplicativo. Motivos:
   - No Windows, a placa não consegue saber onde o cursor está fora da tela principal. É o defeito de origem do DeskHop com vários monitores, e não se resolve na placa.
   - O DeskSwitch já tem essa lógica pronta e testada para o caminho da rede: sabe a posição do cursor, as bordas, e qual tela mostra qual computador naquele momento.
   - A placa fica pequena e fácil de auditar: recebe "troque de lado" e obedece.
   - Onde não há aplicativo rodando (tela de bloqueio, BIOS, um notebook corporativo sem o DeskSwitch), a placa mantém a troca pelo acorde do teclado e o modelo simples do DeskHop.
2. **"USB CDC ou HID específico."** HID específico. O CDC aparece no Windows como uma porta serial e é um cano de bytes livre, o oposto de um canal restrito. O HID específico usa o driver que já vem no Windows, tem mensagens de tamanho fixo e não cria porta nenhuma.
3. **"Não gerar comandos de entrada arbitrários."** Certo, com uma precisão: ao trocar de lado a placa precisa soltar as teclas e os botões que estavam apertados no lado que ficou para trás. Isso é entrada criada pela placa, e deve constar da regra como a única exceção.
4. **Faltou dizer que mudamos a promessa de segurança do DeskHop.** O original garante que nenhum computador fala com a placa. Qualquer canal de controle quebra essa garantia. Por isso o canal tem de ser inofensivo por desenho, e não protegido por senha: no Windows, qualquer programa do usuário consegue abrir um HID específico.
5. **Faltou o limite de dois computadores.** Você tem o desktop, o notebook pessoal e o corporativo. Uma placa atende dois.
6. **A estrutura de pastas está boa, com uma condição de licença.** `DeskSwitch-Hardware` precisa ser um repositório separado e em GPL-3.0, porque o programa da placa deriva do DeskHop. O aplicativo continua MIT. A descrição do protocolo entre os dois deve ser escrita por nós e publicada em MIT, para o aplicativo poder usar sem copiar nada do DeskHop.
7. **Uso corporativo.** Mantém-se o que o texto diz: depende de autorização da organização. Acrescento que um aparelho que se apresenta como teclado é justamente o tipo de coisa que essas políticas olham.

Nada no texto contradiz uma decisão já tomada. O item 1 é o único que muda o rumo.

## Arquitetura proposta

### As regras da placa

1. Encaminha o que o teclado e o mouse mandam, para um lado só de cada vez.
2. Não guarda nem transmite teclas a ninguém além do computador ativo. Não há registro, e a versão de depuração, que escreve numa porta serial, nunca é distribuída.
3. Não aceita do computador nada que vire tecla, clique ou movimento. A única entrada que ela mesma cria é soltar o que estava apertado ao trocar de lado.
4. De um computador ao outro, pela placa, atravessa uma única informação: de que lado o teclado e o mouse estão.
5. O canal de controle tem uma lista fechada de mensagens. O que não está na lista é descartado, e nada é repassado cru à outra metade da placa.

### O canal de controle

Uma interface HID específica, sempre presente, ao lado do teclado e do mouse. Mensagens de tamanho fixo.

| Sentido               | Mensagem                             | Para quê                                                       |
| --------------------- | ------------------------------------ | -------------------------------------------------------------- |
| Aplicativo para placa | Olá, com a versão do protocolo       | Saber se a placa fala a nossa língua                           |
| Aplicativo para placa | Qual é o estado?                     | Lado ativo, teclado e mouse ligados, trava, versão do programa |
| Aplicativo para placa | Troque para o outro lado             | A troca decidida pelo aplicativo                               |
| Aplicativo para placa | Este lado tem aplicativo, ou não tem | Diz à placa quem decide a troca a partir deste lado            |
| Placa para aplicativo | Estado                               | Resposta, e também sozinha quando algo muda                    |
| Placa para aplicativo | Troquei, e por quê                   | Pelo aplicativo, pelo acorde ou pela borda                     |

O ponto exato em que o cursor entra no outro computador não passa pela placa. Vai pela Sincronização, que já existe e é cifrada. Sem Sincronização, o aplicativo do lado que recebe põe o cursor na borda correspondente.

O pior que um programa mal-intencionado consegue por esse canal é trocar o lado do teclado, o que incomoda e se percebe na hora. Ele não lê teclas e não digita.

### Como uma passagem acontece

1. O cursor empurra a borda de uma tela que mostra o outro computador. O aplicativo percebe, como já faz hoje pela rede.
2. O aplicativo manda "troque de lado" à metade da placa ligada nele.
3. A placa solta o que estava apertado, passa a encaminhar para o outro lado e avisa a outra metade.
4. A outra metade conta ao aplicativo de lá: "o teclado chegou".
5. O aplicativo de lá põe o cursor no lugar e, se você quiser, as telas acompanham, como no **Seguir o switch USB**.

Num lado sem aplicativo, a placa decide sozinha com o modelo simples do DeskHop (uma borda da tela principal) e o acorde do teclado.

### Provedores por capacidade, no aplicativo

Hoje o aplicativo tem três caminhos lado a lado em **Teclado e mouse**: Rede, Switch USB e DeskHop. A proposta é descrever cada um pelo que sabe fazer, e o resto do aplicativo perguntar pela capacidade, não pelo nome.

| Capacidade                     | Rede (atual)         | Switch USB de botão | DeskHop original | Placa com o nosso programa |
| ------------------------------ | -------------------- | ------------------- | ---------------- | -------------------------- |
| Encaminhar teclado e mouse     | Sim, pelo aplicativo | Não se aplica       | Sim, pela placa  | Sim, pela placa            |
| Comutação física dos aparelhos | Não                  | Sim                 | Não              | Não                        |
| Perceber a chegada ou a saída  | Sim                  | Sim, pelo USB       | Não              | Sim                        |
| Responder de que lado está     | Sim                  | Só deduzido         | Não              | Sim                        |
| Aceitar "troque de lado"       | Sim                  | Não                 | Não              | Sim                        |
| Funcionar na tela de bloqueio  | Só com o serviço     | Sim                 | Sim              | Sim                        |
| Seguir a disposição das telas  | Sim                  | Não se aplica       | Uma linha só     | Sim, pelo aplicativo       |

Duas regras de convivência:

- **Um só caminho encaminha por vez** entre dois computadores. Rede e placa juntas dariam cada tecla em dobro. Com a placa ativa, a Rede cede.
- **As telas seguem qualquer caminho que saiba avisar.** O que hoje é "seguir o switch USB" passa a valer para a placa também.

Isso não exige mexer no Teclado e mouse atual. A Rede continua como está e passa a ser um dos provedores; os outros entram ao lado. A mudança de código só começa depois de você aprovar este desenho.

## Dependências e licenças

| Projeto        | Licença                            | No programa da placa (GPL-3.0)      | No aplicativo (MIT) |
| -------------- | ---------------------------------- | ----------------------------------- | ------------------- |
| DeskHop        | GPL-3.0                            | Sim, e o resultado continua GPL-3.0 | Não copiar código   |
| deskhopplus    | GPL-3.0                            | Sim, idem                           | Não copiar código   |
| TinyUSB        | MIT                                | Sim                                 | Sim                 |
| Pico-PIO-USB   | MIT                                | Sim                                 | Sim                 |
| pico-sdk       | BSD de 3 cláusulas                 | Sim                                 | Sim                 |
| hid-remapper   | MIT (placa em CC BY 4.0)           | Sim                                 | Sim                 |
| display-switch | MIT                                | Não se aplica                       | Sim                 |
| SimpleKVM      | MIT                                | Não se aplica                       | Sim                 |
| Deskflow       | GPL-2.0 com exceção para o OpenSSL | Não                                 | Não                 |

Dois pontos são interpretação jurídica, e não fato: que um aplicativo MIT que só conversa com a placa por USB é obra separada do programa GPL dela (é o entendimento usual), e que copiar números soltos de um cabeçalho GPL é risco pequeno. O caminho limpo evita os dois: o protocolo é escrito por nós.

Sobre as duas bibliotecas:

- **TinyUSB.** Madura do lado em que a placa se apresenta ao computador. Um chip só se apresenta a um computador, o que explica as duas Pico. O DeskHop usa uma versão antiga (0.16) com correções próprias; a atual é a 0.21.
- **Pico-PIO-USB.** É o que dá à Pico uma porta para o teclado ou o mouse. Funciona e é usada por dois projetos conhecidos, mas tem perto de 50 queixas abertas e manutenção lenta. É o maior risco técnico: é dela que vêm os problemas com aparelhos específicos. Se funciona no chip mais novo (RP2350) não ficou confirmado.

## Atraso

- Ninguém publicou medida do DeskHop. Um projeto vizinho com as mesmas peças (hid-remapper) mede entre 0,5 e 1,5 milissegundo com duas Pico.
- O teto é 1000 leituras por segundo, o mesmo de um mouse comum ligado direto.
- Para medir de verdade: um terceiro chip faz de teclado, aperta uma tecla num instante marcado, e um analisador mede quando ela sai do outro lado. Fica para quando houver placa.

## Se for preciso placa própria

Só vale se a do DeskHop falhar em algo que o programa não resolve. Candidatos a motivo: conectores USB-C, um botão e luzes para o lado ativo, três computadores, proteção melhor nas portas, o chip mais novo.

| Caminho                                 | Dá duas saídas e uma entrada? | Observação                                                                                                      |
| --------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Dois RP2040 com isolador (o do DeskHop) | Sim                           | Provado. É o que recomendo também para a placa própria                                                          |
| Um RP2040 fazendo tudo                  | No papel                      | A biblioteca só deixa o chip se apresentar a um computador; os dois computadores ficariam ligados eletricamente |
| RP2350                                  | Igual ao RP2040               | Corrige o travamento atrás de hubs; falta confirmar a Pico-PIO-USB nele                                         |
| ESP32-S3                                | Não                           | Tem uma porta USB só                                                                                            |
| STM32 com duas portas                   | Em parte                      | Ainda falta a terceira; não aprofundado                                                                         |
| Chips CH32 ou CH9350                    | Em parte                      | Ferramentas fracas, ou programa fechado, que não dá para auditar                                                |

Peças de uma placa com chips soltos no lugar das Pico: perto de 7 a 9 dólares, antes da placa e da montagem. A montagem por encomenda cobra uma taxa de preparo e um valor por tipo de peça. Os números do aparelho no USB (VID e PID) saem de graça para projetos abertos, por pedido público.

## Ideias do display-switch

É um programa que troca a entrada dos monitores quando um aparelho USB chega ou sai, o mesmo que o **Seguir o switch USB** faz desde a 0.39.0. O que vale aprender dele:

1. Preferir agir na chegada do aparelho a agir na saída. O próprio projeto avisa que um monitor dormindo pode voltar sozinho para a entrada anterior.
2. Acordar as telas ao chegar, com um movimento mínimo do mouse, antes de pedir a troca.
3. Se nenhum monitor aparece, esperar 3 segundos e tentar de novo uma vez.
4. Ler a entrada antes e não escrever se já está no destino. O DeskSwitch já faz.

## Etapas sugeridas

Nenhuma começa sem o seu sim.

1. **Comprar uma placa do DeskHop.** A opção montada com caixa. Antes de pagar, confirme na página se as duas Pico vêm soldadas; a página não deixa claro. Ela chega sem programa.
2. **Com a placa na mesa, gravar o programa original** e conferir com o seu teclado e o seu mouse: tudo chega, nada atrasa, o acorde troca de lado. Se não passar aqui, a conversa muda para placa própria.
3. **Aprovar esta arquitetura**, com as mudanças que você quiser.
4. **Criar o repositório do programa da placa**, em GPL-3.0, a partir do DeskHop original, e escrever o protocolo.
5. **Primeira entrega:** a placa conta de que lado está, e as telas seguem. É pouco código na placa e reaproveita o que o aplicativo já tem.
6. **Segunda entrega:** o aplicativo manda trocar, e a passagem pela borda vale para qualquer disposição.
7. **Só então** decidir sobre placa própria.

## O que não foi verificado

- Se a opção "Single Assembled Board+Case" da Elecrow inclui as duas Pico, o preço de cada opção e o prazo. A página só mostrou "a partir de 1,95 dólar", que deve ser a placa nua.
- Se a Pico-PIO-USB funciona no RP2350.
- Receptores Logitech Bolt, e o seu teclado e o seu mouse em particular.
- O uso real de memória do programa do DeskHop, e quanto sobra para o canal novo.
- Se um programa sem privilégio de administrador abre o HID específico no Windows. A página da Microsoft não lista esse tipo entre os que o Windows reserva, e o deskhopplus funciona assim, mas não testei.
- O comportamento no macOS e no Linux.
- Acordar um computador suspenso pelo teclado ligado na placa.
- Os arquivos da placa (KiCad) não foram abertos.
- O deskhopplus foi lido pela página do projeto e por dois documentos dele, não pelo código. Nenhum projeto encontrado mostra a troca de lado mandada pelo computador funcionando; é a parte nova do nosso desenho.
- As pesquisas foram feitas por leitura automática das páginas; os números de versão, preços e nomes de arquivos vieram delas e não foram conferidos um a um.

Fontes principais: [DeskHop](https://github.com/hrvach/deskhop), [deskhopplus](https://github.com/myn/deskhopplus), [TinyUSB](https://github.com/hathach/tinyusb), [Pico-PIO-USB](https://github.com/sekigon-gonnoc/Pico-PIO-USB), [hid-remapper](https://github.com/jfedor2/hid-remapper), [display-switch](https://github.com/haimgel/display-switch), [certificação da placa do DeskHop](https://certification.oshwa.org/de000149.html) e a [página da Elecrow](https://www.elecrow.com/deskhop-fast-desktop-switching.html).
