# Design

## Direção visual

**O painel do comutador.** O DeskSwitch é um instrumento de bancada: mostra qual máquina cada tela está ouvindo. A interface se comporta como a placa frontal de um comutador de vídeo. Superfícies planas e neutras, rótulos gravados, leituras em fonte de largura fixa e uma única luz de seleção.

O tema escuro é a placa do equipamento. O tema claro é a etiqueta impressa do mesmo equipamento. Os dois usam a mesma estrutura e os mesmos estados.

A representação dos monitores ocupa a área principal. O restante da janela existe para ler e operar o que está no mapa.

## Linguagem de traço

A forma informa o estado antes da cor. Esta regra vale para telas do mapa, teclas de entrada e indicadores.

- Traço contínuo ou preenchido: confirmado pelo hardware.
- Traço tracejado: desconhecido, manual ou não confirmado.
- Hachura: indisponível.
- Vermelho: seleção atual e ações destrutivas. Nenhum outro uso.

## Identidade

- CSS puro com variáveis, cores em OKLCH, temas claro e escuro por `light-dark()`.
- Neutros quentes, levemente tingidos. Nunca cinza puro.
- Vermelho de sinalização reservado para seleção e ações destrutivas.
- Duas luzes de estado com croma contido: verde para leitura confirmada e âmbar para falha de comunicação. Sempre acompanhadas de ícone e texto.
- Tipografia Bahnschrift (DIN) em toda a interface, com rótulos em caixa alta e largura semicondensada. Fonte do Windows, sem arquivos embarcados.
- Dados técnicos em Cascadia Mono: resoluções, frequências, códigos VCP, caminhos e ordinais.
- Algarismos tabulares.
- Ícones SVG próprios, traço de 1,5 px, terminais retos.
- Cantos de 2 px. Sem sombras, sem gradientes decorativos, sem cartões genéricos.
- Barra de título integrada com marca, navegação e ações. Barras de rolagem finas no tom das linhas.

## Marca

Uma chave ligada a duas telas (escolha do proprietário, H2, em 29/11/2026): a entrada chega pela esquerda a um pivô redondo, e uma linha curva, de pontas arredondadas, vai até a tela de cima ou a de baixo. As telas são retangulares, deitadas e de cantos suaves; a ligada acende no vermelho de seleção, a outra fica na tinta. Parada, a de cima está ligada. Mesmo desenho de 32 unidades na barra de título, no painel rápido, no ícone do app (sobre um ladrilho escuro arredondado) e na bandeja (sem ladrilho, em tinta clara para a barra escura do Windows e escura para a clara). Se um dia mudar, a versão reta (pivô quadrado, ângulos vivos) é a alternativa já aprovada para teste. Só na bandeja, enquanto o Manter acordado segura o computador, a tela que não está ligada troca a tinta por azul (mais claro na barra escura, mais fundo na clara); é o único azul do produto e não existe dentro da janela.

## Tela principal

- Mapa na proporção das coordenadas lógicas do Windows, com régua de escala. Cada tela mostra o ordinal e, em destaque, a entrada lida com a luz do seu estado. Uma faixa inferior, como a etiqueta de um monitor de parede, traz o nome e o modo.
- O texto das telas mantém tamanho fixo. O conteúdo de cada tela se reduz conforme o espaço disponível, sem supor quantidade, posição ou orientação.
- Trilho de ordinais para selecionar qualquer destino, inclusive os que não aparecem no mapa.
- Teclas de entrada dentro de cada tela, como o menu de fontes de um monitor, sem redimensionar a tela nem repetir os monitores numa lista. Telas pequenas demais escondem as teclas; o painel lateral oferece as mesmas.
- Painel lateral do destino selecionado, nesta ordem: leitura da entrada (com o computador associado, quando houver) e caminho do Windows, avisos, teclas de troca com o resultado da última troca, **De quem é a tela**, **Prévia de passagem do cursor**, leitura DDC/CI e detalhes. O lápis ao lado do nome abre o apelido local.
- De quem é a tela: uma pergunta sobre a entrada que o monitor mostra agora, respondida com um clique. Numa caixa tracejada, como todo pedido ainda sem resposta, a frase "Qual computador está nesta tela agora?", a entrada atual em tinta fraca e uma tecla larga por resposta, com o nome exato deste computador e de cada pareado e, à direita, em tinta fraca, **este computador**, **pareado** ou **pareado, fora de alcance**. A resposta sugerida ganha a moldura na tinta e uma linha que diz o motivo; a resposta em vigor, ao mudar, fica no vermelho de seleção. **Outro nome** troca as teclas por um campo curto. Numa mesa que já usa nomes (há um computador pareado ou alguma entrada com nome), a tela sem dono pergunta sozinha: a caixa sobe para logo abaixo da leitura e a tela do mapa ganha a tecla tracejada **De quem é?** sob a entrada. Respondida, a caixa dá lugar a uma lista pautada só com as entradas que têm computador, a da tela primeiro com a palavra **agora**, o nome à direita e, sob ele, **este computador**, **pareado** ou **só etiqueta**; embaixo, quantas entradas seguem sem computador e a tecla **Mudar**. O lápis do título abre um formulário único para todas as entradas, com teclas pequenas sob cada campo que escrevem o nome exato deste computador e de cada pareado (a escolhida fica no vermelho de seleção).
- Computador associado: na tela do mapa, uma etiqueta em versalete sob a entrada confirmada, como a etiqueta de fonte de um mural de monitores. Some enquanto a troca está pendente ou a entrada é desconhecida.
- Passagem do cursor: as bordas que a tela selecionada compartilha com outras aparecem tracejadas em vermelho no vão entre as telas; o painel lista cada vizinha com a direção, o número, o nome e o computador que mostra agora.
- Nomes nas telas e nas teclas (Configurações → Telas): uma escolha só, **O que mostrar**, entre **Porta**, **Computador** e **Os dois**. Em Os dois, o computador vira o nome grande dentro da tela e a primeira linha da tecla, e a porta desce para a etiqueta e para a segunda linha, menor; todas as teclas do monitor crescem juntas, com ou sem nome, para a fileira ficar alinhada. Logo abaixo, sob o rótulo **Como fica**, uma tela de exemplo do mapa (três entradas, a do meio sem computador) acompanha a escolha na hora. Entradas sem computador podem ficar atrás de uma tecla tracejada **+N**, que as revela; a entrada atual nunca é recolhida.
- Atalho global: uma tecla em relevo (`kbd`) com a combinação (Win para a tecla do Windows), ao lado do nome do perfil; riscada quando o Windows recusou a combinação. O gravador é um campo claro com a tecla dentro; ao clicar, fica tracejado em vermelho e pede "Aperte a combinação…", como qualquer pedido ainda não confirmado. Um × ao lado remove. Recusas aparecem em âmbar sob o campo. Configurações → Atalhos começa por uma busca (lupa, "Nome ou tecla", × para limpar) e lista, sob rótulos gravados, **Aplicativo** e **Perfis**; o editor de perfil usa o mesmo campo. Uma combinação que já tem dono fica sob o campo, que continua tracejado: a tecla em relevo, "Usado por:" em âmbar com o nome na tinta e o botão **Ver os dois**. A lista reduzida aos dois troca a busca por uma faixa tracejada ("Só os dois atalhos que disputam" e a tecla) com **Mostrar todos** à direita. A Hora do Café tem uma linha menor, em tinta fraca, que diz o que ela faz; escondido o Manter acordado, essa linha some.
- Todos os monitores: uma tecla com a palavra **Todos**, um pouco afastada dos números do trilho. Selecionada, o mapa fica sem tela escolhida e o painel mostra **Todos os monitores**: o fader **Juntos** no topo e, em linhas pautadas, cada monitor com o número, o nome, a etiqueta gravada **HDR ligado** quando for o caso, a entrada confirmada à direita e seus faders de brilho e SDR.
- Voltar ao computador: acima do mapa, uma faixa âmbar como os demais avisos, com o título "Enquanto você estava fora, mudou sozinho:", uma linha por monitor (nome em negrito, "porta antes → porta agora" em fonte de largura fixa) e, à direita, **Trazer de volta** (primário) e **Dispensar**. Depois, a mesma faixa neutra lista cada monitor com a luz do resultado. Perto do relógio, o mesmo aviso em uma notificação do Windows.
- Este computador (Configurações): o campo do nome com **Salvar nome** na mesma linha, quantas entradas têm esse nome, a escolha **Ao voltar ao computador** em botões segmentados e **Trazer as telas agora** com a tecla do atalho ao lado.
- Entrada sem computador: num monitor que já tem uma entrada com nome, as outras teclas levam um ponto âmbar de 5 px no canto superior direito, até receberem um nome.
- Perfil em horário: no editor, **Aplicar sozinho** com Sim e Não na linha do título; ligado, as teclas dos dias (segunda a domingo, as mesmas do Manter acordado) e o campo de hora. Nos cartões, um selo com o relógio e "Dias úteis 22:30".
- Teclado e mouse (Configurações): à vista ficam os três modos em botões segmentados, a linha de estado com a luz ("Teclado e mouse neste computador", "em Notebook", "Recebendo de Desktop"), um aviso âmbar logo abaixo quando outro programa de compartilhar teclado e mouse está ativo (o nome dele em negrito) e uma linha pautada por computador pareado, com o nome à esquerda e o estado à direita: a luz verde com "O cursor passa pela tela Studio 27" (e "e também pela direita" quando há um lado escolhido), o círculo cortado de "Fora de alcance" ou o círculo tracejado de "Sem caminho agora.", este com o motivo em tinta fraca embaixo e, quando falta dizer de quem é uma tela, a tecla **Dizer em qual tela ele está**, que leva a Monitores. Depois, em tinta fraca, as duas teclas em relevo que trazem tudo de volta e só o teclado e o mouse. **Seguir as telas**, **Alcançar a tela de bloqueio**, **Onde fica** (um seletor por computador pareado) e **Outros caminhos** ficam em **Mais opções**. Desligado, a página mostra só os modos, uma frase e Mais opções. Enviando, a dica do ícone da bandeja diz para onde.
- Outros caminhos do teclado e mouse: o **Switch USB** e o **DeskHop** são linhas pautadas com o nome, a luz do estado e a tecla **Abrir**. Ficam em Mais opções enquanto não estão em uso e sobem para a página, sob os computadores pareados, quando o switch é seguido ou uma placa é encontrada. Abrir troca a página pela do caminho, com uma tecla discreta de volta (a seta e "Teclado e mouse") no alto. No Switch USB: **Seguir o switch USB** em Sim e Não com a linha de estado (onde o teclado e o mouse estão, e desde quando), o aparelho escolhido com fabricante e produto em fonte de largura fixa e **Escolher outro**, e um seletor de perfil para chegar e outro para sair. A lista de aparelhos é pautada; o que sumiu ou apareceu desde que ela abriu leva a etiqueta **Mudou agora**. Embaixo, em tinta fraca, o que a última apertada do switch fez.
- Área de transferência (Configurações), logo abaixo de Teclado e mouse: os três modos em botões segmentados, a linha de estado com a luz ("Compartilhada com Notebook", "Recebe as cópias dos computadores pareados"), a linha da última cópia (enviando, colocada, não chegou ou recebida, com hora, tipo e tamanho) e um aviso neutro quando uma cópia ficou aqui (privada, grande demais ou só arquivos).
- Manter acordado no perfil: depois dos monitores, uma linha por computador (este, os pareados e os que não estão mais pareados), com o olho no lugar do número e as mesmas teclas de opção das entradas: **Não incluir**, os modos e **Sempre**. Nos cartões, um selo com o olho, o computador e o modo; nos resultados, uma linha por computador.
- Editor de perfil: em cada monitor, duas linhas sob rótulos gravados, **Entrada** com as teclas e **Imagem** com campos numéricos curtos em fonte de largura fixa, alinhados à direita, com o máximo do monitor ao lado e "manter" como texto de espera. Nos cartões, os níveis aparecem depois da entrada com um traço próprio (sol para brilho, círculo meio cheio para contraste, SDR em versalete). Nos resultados, cada nível ocupa uma linha sob o monitor, alinhada à coluna da entrada.
- Entradas deste monitor: o lápis no título de **Trocar entrada** (aceso em tinta enquanto aberto) abre um formulário emoldurado sob as teclas. No alto, a lista que o monitor anuncia, riscada e pontilhada quando as do proprietário ficam no lugar dela, e **Usar as suas no lugar da lista dele** em Sim e Não. Cada entrada é uma linha pautada: o código em fonte de largura fixa, o campo do nome, um × para remover e, embaixo, a luz de como o app a conhece (**Lida aqui agora**, **Lida aqui em** data, **Digitada, nunca lida aqui**). Depois, **Adicionar a entrada atual** com o código lido e um campo curto para digitar um código. Salvas, viram as teclas do monitor em toda parte; a digitada e nunca lida fica tracejada, como qualquer entrada não confirmada, e a leitura ganha a linha **Definida por você · código**.
- Importar perfis: a tecla **Importar** (uma seta entrando num colchete), discreta, ao lado de **Criar perfil**. Abre na bancada, no lugar do editor, e a lista à esquerda descansa como durante a edição. Um bloco por computador pareado, com a luz do estado e **Marcar todos**; cada perfil é uma linha pautada com uma caixa de marcar, os selos do que ele faz aqui, a tela que fica de fora num selo tracejado com o círculo cortado, e o atalho e o horário riscados. A linha marcada ganha a caixa em vermelho e a luz vermelha à esquerda, como o perfil escolhido na lista. Um perfil que não pode vir é uma linha só, com a caixa hachurada e o motivo à direita. Embaixo, **Importar N perfis** (primário), **Cancelar** e a frase de que nada muda nos monitores. Depois, a bancada mostra o resultado, uma linha por perfil: o nome com que entrou, quantas telas vieram e o que ficou de fora. Um lápis pequeno depois do nome troca o nome por um campo; Enter ou sair do campo guarda, Esc desiste, e dar um nome marca a linha.
- Imagem: aberta pelo ícone de controles no cabeçalho do painel, ao lado do lápis; fica aberta ao trocar de monitor até ser fechada. Faders com o valor e o máximo do monitor; o valor acompanha o arrasto e o estado mostra aplicando, confirmado ou o valor que o monitor manteve. Com HDR do Windows ligado, um aviso acima dos faders e o fader **Brilho SDR**, confirmado pelo Windows.
- Painel rápido (bandeja): uma tira da mesma placa, 380 px de largura, sem moldura do Windows, com borda simples, que se ajusta à altura do conteúdo e se ancora perto do relógio. Cabeçalho com a marca e **Abrir DeskSwitch**; depois o quadro de todos os monitores, os perfis como teclas com o raio e o atalho, e o Manter acordado. Em cada monitor do quadro, entre o nome e os faders, as teclas de entrada compactas do mapa, com a confirmada acesa; ao lado do nome fica só o computador daquela entrada. Um resultado sem confirmação deixa uma linha sob as teclas.
- Manter acordado: na barra de título, um olho como trava. Apagado (contorno) quando o Windows pode suspender; aceso, com a pupila na luz verde e a hora final em fonte de largura fixa, enquanto o computador é mantido acordado; pupila âmbar quando uma proteção pausa. Ele abre uma placa suspensa sob a barra, à direita, com **Aplicar em** (quando há pareados), os modos em botões segmentados, **Até as** com um campo de hora e as linhas pautadas de cada computador com sua luz. Em Configurações, a página repete a placa e guarda em **Mais opções** a tela, os gatilhos automáticos, as proteções e a Hora do Café; horários marcados mostram os dias como teclas segmentadas que travam, de segunda a domingo, e dois campos de hora.
- Configurações em guias: uma coluna à esquerda, no tom do painel, com dois grupos sob rótulos gravados, **Neste computador** (Geral, Telas, Atalhos, Manter acordado) e **Entre computadores** (Sincronização, Teclado e mouse, Área de transferência). Cada guia mostra à direita, em tinta fraca, o estado atual em poucas palavras (Ligada, Desligado, Só recebe), para o nome da guia nunca ser cortado; a escolhida fica sobre o papel, com borda e a luz vermelha na borda voltada para a página, como a aba da barra de título. À direita, só a guia escolhida. Na janela estreita, as guias viram uma fileira no alto, sem os grupos e os estados, com a luz embaixo.
- Busca nas Configurações: um campo com a lupa acima da lista de guias (**Procurar opção**; `Ctrl+F` leva a ele). Enquanto há algo digitado, os resultados ocupam o lugar da lista: cada um é uma tecla com o nome da opção, a parte digitada em negrito, e embaixo, em tinta fraca, onde ela mora ("Teclado e mouse · Mais opções"). Escolher um resultado abre a guia, abre Mais opções quando a opção espera ali e marca a opção por uns dois segundos com uma faixa no tom do poço e um contorno fino, que somem sozinhos; o resultado escolhido fica sobre o papel com a luz vermelha, como a guia escolhida. Uma opção que não está na página agora diz embaixo o que a faz aparecer ("Aparece com Enviar e receber.") e leva à escolha que a traz. As setas andam do campo pelos resultados, Enter no campo abre o primeiro e põe o foco na opção, Esc ou o × limpam e devolvem a lista. Sem resultado, uma frase diz o que foi procurado e o que tentar. Na janela estreita o campo é a primeira tecla da fileira e, com algo digitado, a fileira vira uma lista curta sob ele.
- Mais opções e ajuda nas Configurações: o que se ajusta uma vez e se esquece fica atrás de uma linha emoldurada, **Mais opções**, com um ângulo à esquerda que gira ao abrir. Fechada, ela diz em tinta fraca como cada opção de dentro está ("Seguir as telas: sim", "Onde fica: só pelas telas"), e o que difere do padrão aparece na tinta, em negrito: nada precisa ser aberto para ser conferido. Aberta, as opções ficam recuadas sob ela e a linha guarda só o título; ela continua como foi deixada enquanto o app está aberto. Quando alguma opção de dentro não está como vem, a última linha de Mais opções diz quais, pelo nome ("Fora do padrão: Seguir as telas, Onde fica"), com a tecla **Voltar ao padrão** à direita; depois de usada, a mesma linha diz **Voltou ao padrão.** e oferece **Desfazer**, até algo ser mudado de novo ou a página ser deixada. Com tudo como vem, a linha não existe. As explicações longas de cada página ficam atrás do **?** à direita do título, como no mapa.
- Sincronização (Configurações): o interruptor na mesma linha do título; o pedido de pareamento é um cartão com borda vermelha e o código grande em monoespaçada, em dois grupos de três dígitos, com **Os códigos são iguais** e **Cancelar**. A barra inferior avisa um pedido recebido e leva às Configurações. Pareados e encontrados na rede ficam em linhas pautadas, com o estado em glifo. Em cada pareado conectado, depois do estado, a versão que ele roda em fonte de largura fixa e tinta fraca; quando difere da deste computador, ganha um sublinhado tracejado e a dica diz a daqui.
- Monitores de outros computadores: abaixo do mapa, uma linha por monitor que só um computador pareado alcança, com o nome, a entrada confirmada e as teclas daquele computador; o resultado da troca aparece na linha. No painel, **Em outros computadores** diz o que cada computador pareado vê do monitor selecionado.
- Barra de título, à direita: o olho do Manter acordado, **Atualizar monitores** (a seta de giro) e **Sobre** (um i num círculo). À esquerda, entre a marca e as guias, as setas **Voltar** e **Avançar**, apagadas quando não há para onde ir.
- Hora do Café: no fim de Mais opções da guia Manter acordado, sob rótulo gravado, uma frase do que ela esconde e uma linha com a tecla em relevo, **Mudar a tecla** (leva aos Atalhos já filtrados) e **Esconder agora**. Escondido, a janela não tem o olho, a guia, o atalho, os selos nem a seção do painel rápido, e nada ocupa o lugar deles.
- Barra inferior: à esquerda, a leitura em andamento ou os destinos ativos e, ao lado, como terminou o último perfil que se aplicou sozinho (em horário ou pelo switch USB): o glifo de confirmado com "Perfil X aplicado", que some em dois minutos, ou o triângulo com "Perfil X: 2 de 3 confirmados", que fica até um clique; o clique leva a Monitores; à direita, a sessão, um pedido de pareamento quando houver, a versão e a tecla de atualização (uma bandeja com seta para baixo). A versão abre **Sobre**. Uma busca pedida na tecla diz por alguns segundos como foi (Procurando, Atualizado ou o erro); uma versão baixando ou sendo preparada ao lado do app mostra o progresso ("Preparando 0.32.0 · 60%"), e a pronta vira a etiqueta tracejada que abre Sobre. No Sobre, uma barra fina na tinta, sem enfeite, junta o download (primeira metade) e a preparação (segunda). Uma busca automática que falhou só troca o ícone pelo triângulo âmbar, com o motivo na dica.
- Sobre: uma placa de 520 px sobre a janela escurecida, sem sombra. A marca grande, o nome em versalete e a versão com o tipo (instalada ou desenvolvimento) em fonte de largura fixa; uma frase do que o app faz; **Atualizações** com a única ação que cabe; **Sistema** em linhas pautadas (Windows, Electron, este computador, pasta de dados) com **Copiar detalhes**, que deixa a pasta de fora; as notas de privacidade; e o rodapé com o autor, **sanguanini.dev** e **Código no GitHub**. Fecha pelo ×, por Esc ou por um clique que começa e termina no fundo. Abre pelo i da barra de título ou pela versão na barra inferior; não fica em Configurações. Entre as notas, a licença MIT com **Ver a licença** e de onde vieram as ideias. No rodapé, antes dos dois links, a tecla **Primeiro uso** reabre o guia.
- Primeiro uso: a mesma placa do Sobre, com 640 px, o mesmo topo (a marca, o nome e "Primeiro uso" no lugar da versão) e o mesmo jeito de fechar. Uma frase diz que nada foi alterado. Três passos numerados no selo dos ordinais, o primeiro aceso: **Monitores**, em linhas pautadas (ordinal, nome, estado em glifo e palavras, com as entradas em fonte de largura fixa; a linha de quem não respondeu traz a tecla **Ler de novo** à direita), **Computadores** e **Outro computador na mesa**, estes dois marcados como opcionais, cada um com uma frase e uma tecla que leva aonde a coisa é feita. No rodapé, **Começar a usar** na tinta e a nota de que o guia continua em Sobre. Em janela estreita, o estado vai para baixo do nome e cada tecla para baixo da sua frase. Só uma placa por vez: o guia nunca fica sobre o Sobre.
- Perfis rápidos como teclas de predefinição. Pressionar aplica o perfil e lista o resultado individual de cada destino.
- Tela do notebook: na tela do mapa, o círculo cortado de indisponível com "Tela embutida, sem DDC/CI" no lugar da entrada, sem teclas; o painel troca a leitura, as teclas, os computadores por entrada, o ícone de imagem e o botão de diagnóstico por essa linha e uma frase que explica, mantendo a passagem do cursor e os detalhes.
- Quando os códigos lidos não correspondem às portas anunciadas, a tela mostra "Entradas não identificadas" em uma etiqueta tracejada, sem teclas e sem nomes de portas presumidos.
- Periféricos: ver **Caminhos do teclado e mouse**.

## Navegação

- Monitores
- Perfis
- Diagnóstico
- Configurações

Ajuda contextual acessível por um botão de interrogação à direita do bloco correspondente.

## Estados

| Estado                 | Forma                    | Cor          |
| ---------------------- | ------------------------ | ------------ |
| Confirmado             | Círculo preenchido       | Verde        |
| Último valor conhecido | Círculo meio preenchido  | Neutro       |
| Pendente               | Seta                     | Tinta        |
| Em execução            | Arco em rotação          | Tinta        |
| Desconhecido           | Círculo tracejado        | Neutro fraco |
| Inativo                | Círculo vazio            | Neutro fraco |
| Indisponível           | Círculo cortado, hachura | Neutro fraco |
| Erro                   | Triângulo de atenção     | Âmbar        |

Nenhuma operação deve apresentar sucesso sem distinguir comando enviado de estado confirmado.

## Interação

As operações de hardware são executadas fora da interface.

Alterações em lote devem apresentar resultados individuais.

Uma entrada solicitada e ainda não relida aparece em vermelho tracejado: a tecla, e na tela do mapa a entrada anterior seguida da solicitada. Só a releitura a torna contínua. No Diagnóstico, as entradas anunciadas são indicadores, não botões.

Na abertura, só a marca ocupa a janela enquanto a primeira leitura acontece: a linha passa da tela de cima para a de baixo e volta, e a tela ligada acende, como a chave de duas posições; parada quando o Windows pede menos movimento, com o nome e a versão como um carimbo logo abaixo, sobre um trilho de progresso e o destino em leitura. Sem atraso artificial. Nas atualizações seguintes, o painel continua visível e o progresso fica na barra de estado.

Diálogos próprios substituem alert, confirm e prompt.

Um modal fecha pelo fundo somente quando o clique começa e termina no fundo.

Animações curtas, apenas para estado em execução e para a abertura. Respeitar a preferência de movimento reduzido.

## Localização

Português do Brasil e inglês. Textos curtos e técnicos, sem emojis ou travessões.

## Validação visual

Capturas automatizadas das telas nos temas claro e escuro, utilizando dados de teste e configurações isoladas.

A validação definitiva das telas dependentes de hardware exige execução com os monitores reais.
