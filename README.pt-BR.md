# DeskSwitch

**Uma mesa, vários computadores.** O DeskSwitch é um aplicativo para Windows que mostra qual computador cada monitor está ouvindo e troca as entradas dos monitores por DDC/CI: por um clique, um perfil, um atalho ou um horário. Computadores pareados na mesma rede local também podem compartilhar o teclado e o mouse, a área de transferência e o Manter acordado.

[Read in English](README.md) · [Baixar](https://github.com/rodrigokiller/deskswitch/releases/latest) · [Notas de versão](CHANGELOG.md) · [Guia de uso](docs/guia.pt-BR.md)

![A janela principal: o mapa de quatro monitores com a entrada que cada um informa e o painel do monitor selecionado](docs/images/monitors.pt-BR.png)

## O que ele faz

- **Mapa dos monitores.** As telas como o Windows as dispõe, cada uma com a entrada que informa e as teclas de entrada dentro dela. O estado nunca se confunde: confirmado pelo monitor, último conhecido ou desconhecido.
- **Troca de entrada.** Um clique envia o pedido por DDC/CI e lê o monitor de novo para confirmar. Um comando enviado nunca aparece como estado confirmado.
- **Imagem.** Brilho e contraste por DDC/CI, e o brilho SDR do Windows nas telas com HDR, em um monitor ou em todos juntos.
- **Perfis.** Entradas e níveis de imagem de vários monitores de uma vez, aplicados por um clique, por um atalho global ou em horários marcados. Dá para copiar perfis de um computador pareado.
- **Painel rápido.** Um painel perto do relógio com as entradas e o brilho de todos os monitores, os perfis e o Manter acordado, sem abrir a janela.
- **De quem é a tela.** Diga qual computador está numa tela com um clique no nome dele ("Desktop" no DisplayPort, "Notebook" no USB-C) e o mapa passa a mostrar computadores no lugar de portas.
- **Voltar ao computador.** Quando um monitor trocou de entrada sozinho enquanto você estava fora, o DeskSwitch avisa e pode trazer as telas de volta.

Entre computadores, tudo opcional e desligado até você ligar:

- **Sincronização.** Pareie o DeskSwitch de dois ou mais computadores com um código de seis dígitos. Um mostra os monitores do outro e pode trocar uma entrada por ele. Só na rede local, em sessões cifradas.
- **Teclado e mouse.** Use o teclado e o mouse de um computador no outro: o cursor passa pela borda de uma tela que mostra o outro computador naquele momento. Um serviço opcional do Windows permite alcançar a tela de bloqueio.
- **Switch USB.** Com um switch USB comum, de botão, o DeskSwitch percebe o teclado chegando a este computador ou saindo dele e aplica um perfil, para as telas acompanharem o switch, e avisa perto do relógio. Também diz se há uma placa [DeskHop](https://github.com/hrvach/deskhop) ligada.
- **Área de transferência.** Copie num computador e cole no outro: texto, texto formatado e imagens. Cópias marcadas como privadas, como as senhas de um gerenciador de senhas, nunca saem do computador.
- **Manter acordado.** Segure este computador, ou todos os pareados, acordado por um tempo, até um horário ou em horários marcados.

A interface existe em português do Brasil e em inglês, nos temas claro e escuro.

![Um perfil no editor: a entrada e os níveis de imagem de cada monitor](docs/images/profile.pt-BR.png)

## Princípios

- Abrir o aplicativo só lê. Entradas, brilho e contraste mudam apenas por ação sua, aqui ou num computador pareado.
- Resolução, disposição e tela principal nunca são alteradas.
- As teclas de entrada vêm da lista que o próprio monitor anuncia; as manuais aparecem marcadas como não confirmadas. Quando um monitor contradiz a própria lista, a troca pelo aplicativo é desativada para ele, em vez de adivinhada.
- Sem conta e sem telemetria. O aplicativo só acessa a internet para procurar atualizações no GitHub.

## Requisitos e compatibilidade

- Windows 11, x64. Também roda no Windows 11 ARM, por emulação.
- Monitores com o DDC/CI ligado no menu deles, conectados por DisplayPort, HDMI ou USB-C. A tela de um notebook não tem DDC/CI: ela aparece no mapa sem teclas de entrada.
- É usado todos os dias com um ASUS TUF Gaming VG279QM, um Samsung S27A600U (LS27A600U) e um Iiyama G2730HSU. Outros monitores devem funcionar quando anunciam as entradas corretamente, mas não foram testados.
- Um monitor que anuncia a lista errada, incompleta ou nenhuma pode ter as entradas definidas por você: o lápis de **Trocar entrada** pega cada código de uma leitura do monitor, ou digitado, e dá um nome a ele. O Samsung acima é um monitor assim: o exemplar testado já chega com as três entradas comprovadas em bancada preenchidas.
- Alguns monitores, entre eles vários modelos da LG, só trocam de entrada por um comando próprio do fabricante. Esses ainda não são atendidos.

## Instalar

1. Baixe o `DeskSwitch-Setup-<versão>.exe` da [última versão](https://github.com/rodrigokiller/deskswitch/releases/latest).
2. Execute. Ele instala para o usuário atual, sem pedir administrador. O instalador ainda não é assinado, então o SmartScreen do Windows avisa na primeira execução.
3. O DeskSwitch se atualiza sozinho: procura no GitHub Releases pouco depois de abrir e a cada quatro horas, prepara a nova versão em segundo plano e a troca quando o aplicativo reinicia.

Perfis, nomes e preferências ficam em `%APPDATA%\DeskSwitch`.

## Como usar

1. Na primeira vez, um guia mostra o que foi encontrado: os monitores que respondem, com as entradas, e os que não responderam, com o que fazer. Ele continua em **Sobre → Primeiro uso**.
2. **Monitores** abre com o mapa. Escolha uma tela no mapa ou pelo número; o painel ao lado mostra o que ela informa. Clique numa tecla de entrada, na tela ou no painel, para trocar.
3. Em **De quem é a tela**, clique no nome do computador que a tela mostra agora; o lápis ali dá nome a todas as entradas de uma vez. Use o lápis ao lado do nome do monitor para dar à tela um nome seu.
4. O ícone de controles do painel abre **Imagem**: brilho, contraste e brilho SDR.
5. Em **Perfis**, crie um perfil e escolha, para cada monitor, a entrada e os níveis de imagem. Dê um atalho ou um horário, se quiser. **Importar** copia perfis de um computador pareado.
6. O ícone perto do relógio abre o painel rápido. O botão direito nele lista os perfis.
7. Em **Configurações → Sincronização**, ligue a Sincronização nos dois computadores, clique em **Parear** e confirme os mesmos seis dígitos nas duas telas.
8. Com os computadores pareados, ligue **Teclado e mouse** e **Área de transferência** nas Configurações, escolhendo em cada computador se ele envia, recebe ou os dois. `Ctrl+Alt+Shift+Home` encerra o Teclado e mouse a partir de qualquer um dos dois e traz as telas para o computador em que você apertar.

O passo a passo de cada parte está no [guia de uso](docs/guia.pt-BR.md).

## Como funciona

- Electron com electron-vite, React e TypeScript estrito. O renderer roda em sandbox, com isolamento de contexto, e fala com o processo principal só por um objeto `api` tipado.
- As funções do Windows são chamadas com o [koffi](https://koffi.dev/) a partir de workers, para a janela nunca esperar por um monitor. Entradas, brilho e contraste passam pela API de monitor físico (códigos VCP 0x60, 0x10 e 0x12); a disposição e o EDID de cada conexão vêm da API de configuração de vídeo.
- Um monitor é identificado pelo EDID (fabricante e número de série), então dois computadores concordam que veem a mesma tela, seja qual for o cabo de cada um.
- A Sincronização encontra os outros computadores por broadcast UDP e mantém uma sessão TCP por computador pareado, com acordo de chaves X25519 e AES-256-GCM.
- O Teclado e mouse usa ganchos de baixo nível no computador que envia e `SendInput` no que recebe. O serviço opcional da tela de bloqueio é um programa pequeno em C#, em [service/](service/), que roda como LocalSystem e só reproduz teclado e mouse enquanto a tela de bloqueio está aparecendo.
- As regras que não dependem do Electron nem do DOM ficam em `src/shared`, com os testes ao lado.

As regras do produto estão em [PRODUCT.md](PRODUCT.md) e a linguagem visual em [DESIGN.md](DESIGN.md). O estudo de um hardware para o teclado e o mouse está em [docs/hardware.pt-BR.md](docs/hardware.pt-BR.md), e a arquitetura e o protocolo decididos a partir dele, em [docs/hardware-arquitetura.pt-BR.md](docs/hardware-arquitetura.pt-BR.md). Nada disso está programado ainda.

## Compilar a partir do código

No Windows, com Node.js 22.12 ou mais novo:

```
npm ci
npm run dev          # desenvolvimento, com recarga
npm run build        # compilar
npm start            # abrir o app compilado
npm run typecheck
npm test             # as regras, com tsx --test
npm run smoke        # o app compilado com monitores simulados, claro e escuro
npm run smoke:sync   # duas instâncias pareadas em loopback
npm run dist         # instalador por usuário em release/
```

Os cenários simulados usam um perfil isolado e nunca tocam em monitores reais nem nas suas configurações. As capturas deles ficam em `validation/`. `node scripts/smoke.mjs --only=<cenário>` repete um único cenário, e `npm run smoke:dev` roda os principais no modo de desenvolvimento. `npm run service` compila o serviço da tela de bloqueio com o compilador C# que já vem no Windows, e `npm run service:test` confere o canal dele num modo que não toca em tecla nenhuma nem instala nada. `node scripts/icon.mjs` gera de novo os ícones, e `node scripts/docs-shots.mjs`, as imagens desta página. Se o terminal definir `ELECTRON_RUN_AS_NODE`, remova essa variável antes de iniciar pelo npm.

O comando opcional `node scripts/smoke.mjs --live` usa um perfil temporário, mas enumera o hardware real e pede uma leitura DDC/CI a cada monitor identificado; não faz parte dos testes simulados. `npm run dist:dir` gera o app em `release/win-unpacked`, e `npm run smoke:packaged` abre esse executável fora da pasta do projeto, para provar que preload, workers, koffi e recursos carregam do pacote.

Para publicar uma versão, `npm run release` confere o login do `gh`, se a versão do `package.json` é mais nova que a última publicada e se o [CHANGELOG.md](CHANGELOG.md) tem as notas dela. Depois pergunta, gera o instalador e publica primeiro como rascunho, liberando a versão só com todos os arquivos enviados. `npm run release -- --dry` só confere.

## Agradecimentos

Ideias, e não código, vieram do [SimpleKVM](https://github.com/fiddyschmitt/SimpleKVM), do [Deskflow](https://github.com/deskflow/deskflow) e do [DeskHop](https://github.com/hrvach/deskhop).

## Licença

[MIT](LICENSE). Use nos seus projetos.
