# Diagnóstico de seleção de entrada no Windows

**Resultado da bateria autônoma:** [Iiyama, cinco escritas e contraprova passiva](./RESULTADO-Iiyama-2026-11-28.md). A partir da autorização de 28/11, os ensaios de DP/HDMI neste serial podem ser conduzidos sem aprovação por comando, com teto de 12 escritas nesta rodada e parada antecipada por perda de acesso, estado desconhecido ou risco à imagem. A autorização não se estende a outro equipamento, outra propriedade VCP ou à operação normal do app. O protocolo de tentativa individual abaixo documenta a modalidade anterior; não se sobrepõe à autorização da bancada. O estado desconhecido observado encerrou as escritas desta rodada.

Ferramenta de bancada local, não uma ação da interface. Não aplique perfis, não desconecte cabos nem consulte o mesmo monitor com outro utilitário durante uma série. Mantenha as duas fontes ligadas. Se outro programa já estiver consultando monitores, anote isso em vez de encerrá-lo. Os logs ficam em `validation/ddc/`, contêm identificadores locais e não devem ser publicados.

## Reproduzir sem escrita

Para a identificação deste Iiyama, `node scripts/ddc-run.mjs --identify-only 1153600802756` lê o EDID em cache da instância ativa, a string de capacidades completa e os VCPs documentados de entrada e versão. Usa o mesmo bloqueio exclusivo da bateria. Não inicia ControlMyMonitor, não troca a entrada e não salva configurações. [Medição e protocolo condicional](./IDENTIFICACAO-Iiyama-2026-11-28.md).

No desktop, na raiz do DeskSwitch, rode **um comando por vez**:

```powershell
npm.cmd run diagnose:ddc -- --name PL2730H --serial 1153600802756
npm.cmd run diagnose:ddc -- --name PL2730H --serial 1153600802756 --vcp-only
node scripts/ddc-compare.mjs '<caminho do ControlMyMonitor.exe>' 1153600802756
```

- Nativo: cruza `WmiMonitorID` (nome e serial exatos, instância única ativa) com o caminho PnP de `QueryDisplayConfig(QDC_ONLY_ACTIVE_PATHS)`. `DISPLAYn` apenas liga a origem GDI ao `HMONITOR` desta enumeração. Não substitui o caminho se o alvo desaparecer ou ficar ambíguo. Não procura DDC em outras telas. Se o WMI não identificar o monitor no começo da sessão, para antes do DDC.
- A primeira leitura usa as mesmas funções de koffi/Dxva2 do produto: VCP `0x60`, depois a lista de entradas anunciadas (omitida com `--vcp-only`). As seis amostras seguintes, a 0, 0,5, 1, 2, 5 e 10 s, reenumeram e adquirem/liberam um handle por amostra; só leem o VCP. São observações em horários predefinidos, não tentativas até obter sucesso. Os números dos handles podem ser reutilizados e não identificam o monitor.
- O JSONL guarda horários reais monotônicos e UTC, caminho, origem, handles, valor bruto, byte inferior e retorno/duração de cada chamada DDC. `lastError` é capturado na mesma thread imediatamente após BOOL falso, antes do relógio/log; em sucesso é `null`. Falhas da consulta CCD usam seu código de retorno direto. O tempo da enumeração inclui a resolução dos nomes e modos. Uma falha de aquisição/readback é falta de evidência, não uma leitura zero.
- Comparador: cópia local temporária do executável fornecido, sem importar configurações; somente `/GetValue SERIAL 60`, seis processos sequenciais. O código de saída é o valor reportado pelo utilitário, não o BOOL de Dxva2. O tempo inclui iniciar e fechar o processo; não o compare diretamente aos milissegundos de uma chamada nativa. O manual da versão 1.43 documenta opções para usar só o byte inferior e repetir uma **leitura** que falhou; não deduza se foram usadas internamente, muito menos se ele repete escritas.

## Primeira medição: 28/11/2026, desktop, só leituras pelo agente; testes externos simultâneos

Mesmo serial, mesmo caminho ativo do PL2730H (`DISPLAY2`), dois caminhos ativos no desktop em todas as 28 amostras nativas. Todas as leituras válidas retornaram **15**. A imagem não foi observada pelo agente.

O proprietário informou depois que testava ao mesmo tempo, inclusive comandos de troca. Não há horários sincronizados dos comandos externos, das reconexões e da imagem. Os registros abaixo permanecem válidos como observações do desktop, **não como ensaio isolado**: não permitem atribuir uma piscada, troca ou falha a um comando específico, nem comparar confiabilidade das ferramentas. O agente não enviou comandos de entrada ou energia.

| Série em ordem de execução                                                                  | Resultado de leitura do VCP                               | Consulta de capacidades                         |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------- |
| [Nativa A1](../../validation/ddc/2026-11-28T19-10-22.580Z-158296.jsonl)                     | 4/7 válidas; sequência `15, erro, 15, 15, 15, erro, erro` | `GetCapabilitiesStringLength` falhou em 371 ms  |
| [Nativa B1, só VCP](../../validation/ddc/2026-11-28T19-12-02.887Z-206296.jsonl)             | 7/7 válidas                                               | Não consultada                                  |
| [ControlMyMonitor 1.43](../../validation/ddc/control-2026-11-28T19-12-14.642Z-274868.jsonl) | 6/6 retornaram 15                                         | Não observável por `/GetValue`                  |
| [Nativa B2, só VCP](../../validation/ddc/2026-11-28T19-12-56.617Z-90260.jsonl)              | 7/7 válidas                                               | Não consultada                                  |
| [Nativa A2](../../validation/ddc/2026-11-28T19-13-08.967Z-303472.jsonl)                     | 7/7 válidas                                               | Tamanho em 3.117 ms; lista retornou `1, 15, 17` |

As quatro falhas em A1 (três leituras e uma consulta de tamanho) retornaram `0xC0262589`, `ERROR_GRAPHICS_DDCCI_INVALID_MESSAGE_COMMAND`: o Windows reportou campo de comando inválido em uma mensagem DDC/CI. A leitura nativa de `0x60` levou 56 a 67 ms, arredondados. Não houve falha ao adquirir ou liberar handles, nem mudança observada do caminho durante as falhas. Isso identifica qual chamada de leitura falhou, não a causa. No app, quando a lista de entradas falha, a troca pode nem chegar a `SetVCPFeature`; isso é diferente de enviar o comando sem ver mudança na tela.

### Observação visual do proprietário

Após trocar de notebook, relatou uma piscada com retorno ao DP. Em outra ocasião, com `Auto` e após reconectar o HDMI, viu o notebook no Iiyama após pedir `17` pelo notebook. O retorno para DP com `15` não foi confiável; relatou também tentativa sem sucesso a partir do notebook. Uma leitura externa devolveu `17`; o trecho não contém uma leitura depois do último `SetValue 15`. Não sabemos qual fonte tinha sinal em cada instante, se o monitor fez seleção automática, nem se escritas foram aceitas em ambos os sentidos. O [manual do PL2730H](https://iiyama.com/f/2e73c9efc8fc286f6cacc164bed7a0f6_gb-g2730hsu-usermanual-e-revn.pdf), seção _Input Source_, distingue busca de sinal em `Auto` e seleção fixa em modo manual. Não determina o acesso DDC pela porta de vídeo inativa.

## Linha de base com o desktop visível e o ControlMyMonitor fechado

28/11/2026, 16:37 de Brasília. O proprietário informou que fechou o utilitário e que a imagem inicial era do desktop pelo DP, com o notebook de teste ligado por HDMI. A verificação local encontrou zero instâncias do ControlMyMonitor no desktop antes e depois; os processos do notebook não foram inspecionados. Na [série nativa só de leitura](../../validation/ddc/2026-11-28T19-37-14.659Z-40684.jsonl), o mesmo PL2730H, serial `1153600802756`, permaneceu em `DISPLAY2` nas sete amostras ao longo de 10 s. Todas retornaram `15` (59 a 65 ms por chamada); sete liberações de handle bem-sucedidas, nenhuma escrita e nenhuma consulta de capacidades. Isso confirma a leitura pelo DP enquanto ele está ativo, não a causa das falhas anteriores nem o acesso pelo DP quando o HDMI estiver visível.

## Primeira escrita controlada: desktop → HDMI

28/11/2026, 16:40:30 de Brasília. [Registro da tentativa autorizada](../../validation/ddc/2026-11-28T19-40-25.530Z-34512.jsonl). O Iiyama reportava `15` e anunciou `1, 15, 17`. Pelo desktop, uma única chamada `SetVCPFeature(0x60, 17)` retornou `TRUE` em 54,76 ms. A leitura imediata no mesmo handle falhou com `0xC0262589`, com o caminho ainda presente. Ao readquirir o handle, todas as seis leituras, de 0,14 a 10,07 s depois do retorno da escrita, reportaram `15`. O mesmo caminho PnP e `DISPLAY2` permaneceram nas amostras. Nenhum `17` observado; sem tempo de estabilização para HDMI mensurável, sem evidência de perda persistente do caminho e sem conclusão sobre o sinal ou uma possível mudança breve entre amostras. Não houve segunda escrita nem retorno automático. Relato visual pendente.

## Protocolo para novas medições

Preparação em 28/11/2026 às 16:33 de Brasília: o proprietário relatou imagem do desktop (DP, Estender); o notebook não corporativo estava ligado ao HDMI (Espelhar). Sem nova reconexão relatada. No desktop, WMI e `QueryDisplayConfig` identificaram o serial `1153600802756` no caminho ativo `DISPLAY2`, com dois caminhos ativos no total. Havia duas instâncias do ControlMyMonitor abertas no desktop; isso não prova tráfego DDC naquele instante. A série de `0x60` foi adiada para não misturar clientes. Nesta verificação não houve consulta VCP, escrita ou encerramento de processos do proprietário.

1. Manter a montagem como está. Antes de medir, combinar uma janela sem comandos, aplicativos consultando DDC, reconexões ou mudanças no menu em nenhum dos dois computadores. Anotar qual notebook está ligado, quem aparece no Iiyama e o modo do menu, se conhecido; não mudar a entrada para preparar o teste. Fazer primeiro uma série **só de leitura** a partir do desktop (`--vcp-only`). Com o notebook visível, uma leitura de `17` pelo desktop e o relato visual correspondente evidenciam comunicação pelo DP inativo naquele instante. Sem caminho ativo identificado, a ferramenta nem chega ao DDC; com caminho e leitura falha, registrar o erro. Não concluir que o monitor está com defeito em nenhum dos dois casos.
2. Só depois de combinar computador emissor, serial, origem, destino e observação visual, pedir autorização para uma única escrita. Por exemplo, com origem confirmada em DP e autorização para HDMI, acrescentar `--once --from 15 --to 17` ao primeiro comando nativo. A direção inversa exige combinação própria. O modo exige leitura inicial igual à origem, destino anunciado, serial WMI reconfirmado, caminho ainda único e um só monitor físico. Se não satisfizer essas condições, não escreve, nem repete para forçar. Não usar `--vcp-only` para contornar a verificação. Manter outro meio de acompanhar a conversa e o seletor físico acessível.
3. Há no máximo um `SetVCPFeature` por execução. O log registra a intenção antes da chamada e o BOOL, erro em falha e duração ao voltar. Confere o caminho antes do readback imediato no mesmo handle. Depois faz seis amostras **só de leitura** com handles novos; o relógio desta série começa no retorno da escrita. O supervisor limita a sessão nativa a 45 s. Se for interrompida após a intenção, a entrega é desconhecida. Não reaplicar, não reverter.
4. Reportar separadamente: (a) caminho enumerado ou ausente no desktop, (b) entrega reportada pela API, (c) leituras e primeira dupla consecutiva com o destino e a mesma origem GDI, incluindo o estado final, (d) **imagem vista pelo proprietário**: desktop, notebook ou sem sinal e tempo aproximado. A primeira dupla não mede o instante da mudança física nem garante que leituras futuras continuarão estáveis.
5. Se o notebook estiver visível e o desktop continuar lendo o VCP pelo DP, há evidência de comunicação pela entrada inativa **nesta montagem e direção**. Caminho ausente ou falha DDC não são a mesma coisa; ausência na lista ativa não prova que o cabo foi removido. Para testar o sentido inverso ou comparar uma escrita via ControlMyMonitor, obter nova autorização e estabelecer a mesma situação inicial; nunca testar os dois seguidos por conta própria.

## Samsung LS27A600U: USB-C, brilho e contraste

**Relato externo sobre a entrada.** Em 30/10/2026, um [proprietário do LS27A600U](https://github.com/waydabber/BetterDisplay/discussions/4222#discussioncomment-19289735) relatou ter conseguido selecionar USB-C no Windows 11 e no macOS com o firmware comunitário `1017.0`. O título da discussão menciona o LS27A800U. Segundo o [autor da modificação](https://github.com/waydabber/BetterDisplay/discussions/4222#discussioncomment-19287829), o código 27 decimal (`0x1B`) funciona com ela mesmo sem constar na lista de entradas anunciadas. O [suporte da Samsung Brasil](https://www.samsung.com/br/support/model/LS27A600UULXZD/) lista `1016.0` para a variante brasileira. Não consultamos o firmware instalado no exemplar local neste ensaio. O relato não prova que ele precise da modificação e não justifica enviar esse código por suposição.

**Leituras no exemplar local, 28/11/2026 (Brasília).** Pelo DP do desktop, no alvo único LS27A600U / SAM7173, às 22:45 o brilho (VCP `0x10`) retornou **100/100**. A primeira leitura do contraste (`0x12`) falhou, sem valor; às 22:46, em uma consulta separada com um novo handle, retornou **75/100**. A consulta de capacidades nessa segunda sessão não retornou uma lista. Não houve escrita, troca de entrada nem alteração de firmware. Os dois valores demonstram leitura de ajustes de imagem, não escrita nem seleção de USB-C.

**Entradas, 29/11/2026 (Brasília).** No mesmo alvo único, o Windows informou caminho DisplayPort. Às 01:32:58, a consulta nativa extraiu `0x01, 0x03` da lista de entradas; a leitura de `0x60` retornou `0x06`. Na captura do proprietário havia lista, mas a leitura da entrada falhara. Em uma abertura isolada do build local ocorreu o inverso: o `0x06` respondeu, mas a lista de portas não pôde ser lida. Nenhum desses casos identifica qual código seleciona DP ou USB-C. Não foi enviada escrita.

Na conferência final da 0.5.1 com esse monitor conectado, o mapa mostrou **Entradas não identificadas**, sem botões de troca no mapa ou no painel. O Diagnóstico preservou `0x06` e a lista `0x01, 0x03` como **Leitura recebida**, sem indicar uma porta física confirmada.

### Comparação com o menu físico

Em 29/11/2026, o proprietário identificou a imagem no próprio Samsung. O desktop fez somente leituras de `0x60` em `LS27A600U`, serial `HNMX200072`, identificado por WMI e pelo caminho `SAM7173` antes de acessar o monitor físico. O mesmo caminho DisplayPort do desktop permaneceu ativo em todas as amostras, inclusive enquanto o Samsung mostrava o notebook. O diagnóstico não rodou no notebook.

| Hora da série (Brasília)                                               | Imagem confirmada pelo proprietário                                          | Leitura nativa pelo desktop                  |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------- |
| [02:09:50](../../validation/ddc/2026-11-29T05-09-47.954Z-123688.jsonl) | Desktop por DP; o proprietário descobriu depois que o cabo USB-C estava fora | 6 de 7 retornaram `0x06`; a primeira falhou. |
| [02:19:42](../../validation/ddc/2026-11-29T05-19-40.590Z-237760.jsonl) | Conectou o USB-C, selecionou USB-C no menu e viu o notebook                  | 5 de 7 retornaram `0x0F`; duas falharam.     |
| [02:22:16](../../validation/ddc/2026-11-29T05-22-14.540Z-52564.jsonl)  | Voltou apenas o seletor para DP, mantendo ambos os cabos; viu o desktop      | 7 de 7 retornaram `0x06`.                    |

Os horários são das leituras, não do instante do encaixe do cabo ou do acionamento do menu. As três falhas de leitura foram `0xC0262589`; nenhuma foi contada como zero. Os dois últimos ensaios distinguem a mudança de fonte da presença do cabo. As duas tentativas de [ler as capacidades antes da conexão USB-C](../../validation/ddc/2026-11-29T05-10-59.674Z-165776-samsung-caps.jsonl) falharam. Às 02:24, com ambos os cabos e o desktop visível, a [resposta integral](../../validation/ddc/2026-11-29T05-24-35.689Z-83336-samsung-caps-both.jsonl) trouxe literalmente `60(01 03)`. Nenhum dos dois códigos observados durante a exibição foi anunciado como destino.

**O que isso permite:** neste exemplar e nesta montagem, associar a leitura `0x06` à imagem DP e `0x0F` à imagem USB-C. Não estabelece que escrever esses valores seleciona essas portas. Nenhuma escrita, tentativa em outro alvo, gravação persistente ou alteração de firmware. Manter a proteção nos botões e perfis. Não há motivo para pedir nova demonstração de vídeo com esses cabos. Uma eventual experiência de escrita fora da lista exige decisão específica do proprietário, em bancada separada e com o menu à mão; não generalizar os valores para outros monitores.

### Ensaio de escrita no Samsung

Em 29/11/2026 (Brasília), a [série de bancada](../../validation/ddc/2026-11-29T06-22-02.579Z-162320.jsonl) obteve seis leituras de `0x06` e uma falha. A lista de entradas continha `0x01` e `0x03`. A [consulta de firmware por VCP 0xC9](../../validation/ddc/2026-11-29T06-22-27.988Z-samsung-fw.jsonl) retornou 544 (`0x0220`). A versão comercial foi identificada posteriormente no menu como 1014.0.

O proprietário confirmou o desktop visível no Samsung e o notebook ligado por USB-C com sinal. Autorizou uma tentativa DP para USB-C. O diagnóstico vinculou o serial da comparação física ao caminho DisplayPort e releu `0x06` antes do envio. Às 03:22:57, a chamada de escrita `0x60 = 0x0F` retornou sucesso. Em novos handles, as leituras após aproximadamente 5 e 7,5 segundos falharam. Aos 10 segundos, a leitura retornou `0x06`. O proprietário viu a tela piscar e voltar ao DP. A imagem do notebook não se manteve e uma passagem breve por ela não pôde ser confirmada. O único envio foi o de ida. [Registro da tentativa](../../validation/ddc/2026-11-29-samsung-single-dp-usbc.jsonl).

Após o ensaio, o proprietário encontrou **System → Auto Source Switch** em **Off**. O manual descreve a seleção de um dispositivo recém-conectado quando falta sinal. As duas fontes já estavam conectadas durante o ensaio. [Manual Samsung S60UA, p. 34](https://www.manualslib.com/manual/3227421/Samsung-S27a60-U-Series.html?page=34).

O teste demonstra que esse envio não selecionou USB-C de forma estável nesta montagem. A causa continua aberta. O valor `0x1B` do relato sobre o firmware comunitário não foi testado neste exemplar.

### Rodada com as duas fontes ligadas

Em 29/11/2026 o proprietário autorizou sucessivos testes de seleção de entrada neste Samsung e a exceção por serial para os botões individuais nas direções comprovadas. Cada comando abaixo foi enviado pelo desktop ao mesmo exemplar. A bancada conferiu o serial ativo via WMI, o caminho DP e a leitura de origem. Os resultados referem-se a este exemplar e montagem.

| Comando VCP 0x60                                                                                                                                       | Resultado observado                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [27 a partir de DP](../../validation/ddc/2026-11-29T06-31-59.256Z-samsung-27.jsonl)                                                                    | Primeira API falhou. Na repetição, com pausa após a leitura, a API aceitou. As últimas três leituras deram 6 e o desktop permaneceu.                              |
| [15 a partir de DP](../../validation/ddc/2026-11-29T06-32-26.600Z-samsung-15.jsonl)                                                                    | A primeira API falhou. Na repetição aceita, todas as cinco releituras deram 6.                                                                                    |
| [1](../../validation/ddc/2026-11-29T06-32-47.535Z-samsung-1.jsonl) e [3](../../validation/ddc/2026-11-29T06-33-08.420Z-samsung-3.jsonl) a partir de DP | Os dois valores anunciados foram enviados separadamente. A última leitura de cada ensaio foi 6. O proprietário continuou vendo o desktop.                         |
| [15 a partir de USB-C visível](../../validation/ddc/2026-11-29T06-33-49.863Z-samsung-15.jsonl)                                                         | Origem lida 15. O envio de 15 foi aceito. As quatro últimas leituras deram 6 e o proprietário confirmou a passagem do notebook para o desktop, sem mexer no menu. |
| [6 a partir de DP](../../validation/ddc/2026-11-29T06-34-24.459Z-samsung-6.jsonl)                                                                      | O proprietário viu **HDMI sem sinal**. O monitor leu 15 três vezes. Esse código também havia sido lido com o notebook visível em USB-C.                           |
| [5 após o HDMI sem sinal](../../validation/ddc/2026-11-29T06-35-36.491Z-samsung-5.jsonl)                                                               | A chamada foi aceita e houve uma leitura de 5. A imagem continuou em HDMI sem sinal segundo o proprietário.                                                       |
| [15 após HDMI sem sinal](../../validation/ddc/2026-11-29T06-36-15.082Z-samsung-15.jsonl)                                                               | Origem lida 5. O comando foi aceito e as duas últimas leituras deram 6. O proprietário voltou a ver o desktop.                                                    |

O botão **DisplayPort** usa escrita 15 e procura a leitura 6. O valor lido 15 é ambíguo entre USB-C e HDMI sem sinal, conforme a imagem conferida. A lista anunciada continua visível no Diagnóstico. A seleção manual por serial fica separada dos valores numéricos de perfis existentes.

A comparação local em memória dos dois arquivos de firmware publicados encontrou cinco bytes diferentes em imagens de 2 MiB. Há mudanças nos valores associados à leitura e à seleção de entrada e na identificação da versão. Isso se refere aos arquivos distribuídos. O proprietário identificou posteriormente a versão instalada como M-A6U00SGZA-1014.0. [Samsung Brasil](https://www.samsung.com/br/support/model/LS27A600UULXZD/) e [relato do autor do firmware comunitário](https://github.com/waydabber/BetterDisplay/discussions/4222#discussioncomment-19287829).

**Auto Source Switch ligado.** Com o notebook acordado, o proprietário manteve o desktop visível e alterou apenas o Auto. A [escrita 6](../../validation/ddc/2026-11-29T06-39-02.265Z-samsung-6.jsonl) voltou a produzir HDMI sem sinal, com três leituras de 15. No [retorno usando a função compilada da 0.6.0](../../validation/ddc/2026-11-29T06-40-06.698Z-samsung-build.jsonl), o resultado inicial foi envio sem confirmação e uma consulta posterior leu 6. O build passou a admitir mais releituras antes de concluir, preservando o limite de um envio por clique. A [tentativa com 27 e Auto ligado](../../validation/ddc/2026-11-29T06-41-37.158Z-samsung-27.jsonl) teve retorno positivo da API, uma leitura de 6 e quatro falhas de leitura. A ida para USB-C continua sem demonstração.

O proprietário observou no menu do próprio Samsung que **USB-C Switch** só fica disponível quando **Auto Source Switch** está em **On**. O valor de USB-C Switch durante a rodada acima não foi registrado. O notebook já estava conectado. O cenário com as duas opções explicitamente ligadas e uma nova conexão USB-C continua sem validação. O proprietário prefere deixar o Auto em Off no uso diário.

**Validação final pelo DeskSwitch.cmd, versão 0.6.0.** Com o notebook em USB-C, o proprietário acionou o botão DisplayPort no DeskSwitch pelo desktop. Confirmou a imagem do desktop e a confirmação exibida pelo aplicativo. O botão está validado de ponta a ponta neste Samsung, nesta direção.

### Verificação dos valores 13 e 16 com o Auto em Off

Em 29/11/2026, com ambas as opções automáticas em Off segundo o proprietário, o desktop identificou novamente o serial da bancada e leu 6 antes de cada envio pelo VCP de entrada. Testamos 13 porque esse é o identificador interno que a modificação comunitária atribui ao pedido USB-C. Testamos 16 como hipótese de uma segunda entrada DisplayPort.

- [Envio direto de 13](../../validation/ddc/2026-11-29T06-46-44.759Z-samsung-raw13.jsonl). A API aceitou o comando. As cinco releituras, de 1,5 a 18 segundos, deram 6.
- [Primeiro envio de 16](../../validation/ddc/2026-11-29T06-47-12.611Z-samsung-dp2-16.jsonl) e [repetição](../../validation/ddc/2026-11-29T06-47-37.997Z-samsung-dp2-16.jsonl). A primeira chamada falhou e a segunda foi aceita. Ambas tiveram cinco releituras de 6. Nenhum ensaio demonstrou seleção de USB-C. O estado visual não foi medido por software.

Na imagem oficial brasileira 1016.0 examinada em memória, a rotina de escrita analisada compara o valor recebido com 5, 6 e 15. Cada caso atribui uma entrada interna. Na imagem comunitária 1017.0, a comparação com 6 é substituída pela comparação com 27, que atribui a entrada interna 13. As duas imagens também diferem na leitura da entrada. Esse exame explica por que enviar o identificador interno pela interface externa não reproduz necessariamente o efeito da modificação. A conclusão se limita a essa rotina e a esses dois arquivos. [Suporte Samsung Brasil](https://www.samsung.com/br/support/model/LS27A600UULXZD/) e [relato no exemplar com firmware comunitário](https://github.com/waydabber/BetterDisplay/discussions/4222#discussioncomment-19289735).

**Conferência no menu físico em 29/11/2026.** Modelo LS27A600UULXZD, serial do menu 0M3DHNMX200072N, versão M-A6U00SGZA-1014.0, HDR ligado e FreeSync desligado. O proprietário estava consultando o menu durante os testes de 13 e 16. Relatou uma piscada e que via DP, sem conseguir acompanhar a imagem de cada tentativa. As releituras desses dois testes são evidência eletrônica. A validação visual anterior do botão DisplayPort foi um ensaio separado. Os arquivos de firmware comparados eram o oficial 1016.0 e o comunitário 1017.0.

### Troca com o firmware comunitário 1017.0

Em 29/11/2026, o proprietário confirmou a versão 1017.0 no menu. A [ida para USB-C](../../validation/ddc/2026-11-29T07-07-18.554Z-samsung-new-27.jsonl) começou com leitura 15. A escrita 27 foi aceita, o proprietário viu o notebook e quatro releituras retornaram 27. A [volta para DisplayPort](../../validation/ddc/2026-11-29T07-07-45.208Z-samsung-new-15.jsonl) começou com 27. A escrita 15 foi aceita, o proprietário voltou a ver o desktop e uma releitura retornou 15. Houve falhas intermitentes de leitura nas duas direções. O DeskSwitch 0.7.0 usa esses códigos para o exemplar atualizado. A confirmação pelo aplicativo exige duas respostas iguais para o destino, aceitando falhas entre elas. Uma resposta diferente reinicia a contagem.

## Samsung: teste do HDMI (roteiro e resultado)

**Executado em 01/12/2026**, com o proprietário olhando a tela e o DeskSwitch fechado. A [leitura inicial](../../validation/ddc/2026-12-01T04-58-11.689Z-237628.jsonl) deu 15. A [escrita 5](../../validation/ddc/2026-12-01T04-58-43.258Z-227280.jsonl) foi aceita: as releituras de 1 s e 2 s deram 5, as de 5 s e 10 s não responderam, o Windows manteve os três caminhos ativos e o proprietário viu **HDMI sem sinal** (não há nada ligado no HDMI). A [volta com 15](../../validation/ddc/2026-12-01T04-59-29.662Z-199468.jsonl) partiu da leitura 5, foi aceita, cinco de seis releituras deram 15 e o proprietário voltou a ver o desktop. Neste exemplar, com o firmware 1017.0, o HDMI é o código 5, enviado pelo DisplayPort. Não foi testado a partir do USB-C nem com um aparelho ligado no HDMI. O DeskSwitch 0.36.0 oferece a tecla HDMI ao lado de DP e USB-C. O roteiro usado fica abaixo.

Combinado com o proprietário em 29/11/2026: o teste é feito junto com ele, quando estiver no desktop e avisar. Antes, ele fecha o DeskSwitch pelo **Sair** da bandeja (o app também lê os monitores) e mantém o seletor físico do Samsung à mão. O Samsung está no firmware comunitário 1017.0, em que a troca aceita 5, 15 e 27; 15 (DP) e 27 (USB-C) estão validados, e o 5 deve ser o HDMI. Como o monitor anuncia 1 e 3, que ele não tem, `--unadvertised` libera um código fora da lista só para o serial `HNMX200072`, uma escrita por execução, a partir da entrada lida no início.

Um comando por vez, no desktop, na raiz do DeskSwitch:

```powershell
npm.cmd run diagnose:ddc -- --name LS27A600U --serial HNMX200072 --vcp-only
npm.cmd run diagnose:ddc -- --name LS27A600U --serial HNMX200072 --once --from 15 --to 5 --unadvertised
npm.cmd run diagnose:ddc -- --name LS27A600U --serial HNMX200072 --once --from <valor lido depois do 5> --to 15 --unadvertised
```

1. Leitura só do VCP: deve dar 15, com o desktop na tela. Se não der, nada é escrito.
2. Envio do 5. O proprietário diz o que vê: HDMI com imagem, "HDMI sem sinal" ou nada mudou. As releituras dizem o código que o monitor informa no HDMI.
3. Volta ao DP com 15, a partir do valor lido no passo 2. Se a imagem não voltar, o seletor físico resolve.

Se o HDMI for confirmado na ida e na volta, a tecla HDMI entra no par verificado do Samsung, ao lado de DP e USB-C.
