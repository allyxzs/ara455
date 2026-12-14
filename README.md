# ARA 455 · Turno

![Demonstração do ARA 455 Turno: quadro de turnos de fábrica em parede de tijolos, placa de esmalte verde com o número 455, relógio de ponto marcando 08:00 e sirene acesa; a esteira de cobertura da semana se revela até a lacuna hachurada da noite de quinta, e os cartões de ponto de Ana, Bruno, Carla, Diego e Elisa são pendurados um a um, com o selo de sobrecarga em Ana e o de próximo em Elisa](assets/demo.gif)

<p align="center">
  <img src="assets/logo.svg" alt="Logotipo do ARA 455: cartão de ponto com relógio marcando a troca de turno, sirene vermelha e placa mostarda 455 sobre placa verde de fábrica" width="140">
</p>

## Quem bate o ponto, quem cobre a noite

Análise de escalas de plantão (*on-call*) que roda **só na sua
máquina**: nenhum nome da escala é enviado a serviço nenhum, não há
rede, conta nem telemetria. Aponte para a pasta onde moram os
arquivos da escala da sua equipe e veja o quadro inteiro — como um
**quadro de turnos de fábrica**, com relógio de ponto, sirene para
lacuna e um cartão de ponto por pessoa — com os avisos que
importam: **lacunas** de cobertura, **sobreposições**,
**sobrecarga** semanal, **noite demais**, **descanso curto** e o
**rodízio justo** (quem deveria pegar o próximo plantão, e por
quê). Em TypeScript no Node 22+, com **zero dependências** e sem
etapa de build (tipos erasáveis, *type stripping* nativo).

Faz parte da família **4xx**: ferramentas de desenvolvimento locais
e privadas, uma especialidade por número.

![Print da interface: placa de esmalte verde industrial sobre parede de tijolos, relógio de ponto e sirene com o aviso de 1 lacuna, esteira de cobertura da semana com o trecho hachurado da noite de quinta descoberta e os trechos em dobro em mostarda, cinco cartões de ponto pendurados com barras de dia e noite — Ana com selo de sobrecarga e Elisa com selo de próximo — e faixa de cortiça com os avisos](assets/print.png)

## O que ele lê

A varredura é recursiva e lê **só** arquivos cujo nome anuncia
escala — contém `escala`, `turno`, `plantao`, `oncall`/`on-call`,
`roster` ou `schedule` — com uma destas extensões:

| Arquivo | Formatos aceitos |
|---|---|
| `*.json` | lista de turnos; objeto com `turnos`/`escala`/`plantao`/`shifts`; ou `pessoas` com `turnos` aninhados |
| `*.csv` | cabeçalho + linhas, delimitador `,` ou `;`, campos entre aspas |
| `*.ics` | eventos `VEVENT` com `DTSTART`/`DTEND` (ou `DURATION`); a pessoa vem de `ATTENDEE;CN=...` ou do `SUMMARY` (`Plantão: Ana`) |

Campos de cada turno (aliases em português e inglês, com ou sem
acento): `pessoa`/`nome`/`quem`/`plantonista`, `inicio`/`comeco`/
`start`, `fim`/`termino`/`end` e, opcional, `equipe`/`time`/`team`.
Exemplo mínimo:

```json
[
  {"pessoa": "Ana", "inicio": "2026-01-05T20:00:00Z", "fim": "2026-01-06T08:00:00Z", "equipe": "plataforma"},
  {"pessoa": "Bruno", "inicio": "2026-01-06 08:00", "fim": "2026-01-06 20:00", "equipe": "plataforma"}
]
```

**Convenção de tempo:** horários com fuso (`Z` ou `±hh:mm`) são
respeitados; horários ingênuos, sem fuso, são lidos como **UTC** —
assim a mesma escala produz a mesma análise em qualquer máquina.
Noite é 22h–06h, fim de semana é sábado e domingo e a semana vai
de segunda a domingo, tudo nesse relógio. A varredura pula
`node_modules`, `.git`, `dist`, `build`, `coverage` e afins, não
segue links simbólicos e tem teto de 500 arquivos de até 2 MB.

## O que ele aponta

- **Cobertura e lacunas** — varredura de eventos sobre o período
  inteiro (do primeiro início ao último fim): percentual coberto,
  cada trecho sem ninguém, trechos com 2+ pessoas ao mesmo tempo e
  o pico de simultaneidade.
- **Cartão de ponto de cada pessoa** — horas totais e participação
  (%), horas de noite, horas de fim de semana, maior semana,
  sequência de dias corridos com turno, menor descanso entre
  turnos e há quanto tempo foi o último.
- **Sobrecarga e descanso** — avisos com limiares explícitos (são
  heurísticas de conversa, não regra trabalhista):

  | Aviso | Limiar |
  |---|---|
  | `lacuna` | qualquer trecho do período sem ninguém |
  | `sobrecarga-semanal` | mais de 48h numa semana (seg–dom) |
  | `noite-demais` | mais de 40% das horas da pessoa entre 22h e 06h |
  | `descanso-curto` | menos de 12h entre o fim de um turno e o início do próximo |
  | `sobreposicao-propria` | a mesma pessoa em dois turnos ao mesmo tempo |
  | `desigualdade` | quem mais fez fez mais que 2× quem menos fez |
  | `entrada-invalida` | turno sem nome, com data ilegível ou fim antes do início (ignorado, sem derrubar a análise) |

- **Rodízio justo** — média, mediana, coeficiente de Gini das
  horas (0 = igual para todos, 1 = uma pessoa faz tudo), razão
  máx/mín e a **fila do próximo plantão**: cada pessoa tem um
  placar de `horas + ½·noite + ½·fim de semana`; quem tem o menor
  placar é o próximo sugerido, com desempate por maior descanso
  desde o último turno. A sugestão vem com o motivo escrito.

![Gráfico gerado pelo código: barras de horas por pessoa na semana de exemplo, com o trecho de noite em azul-marinho, Ana em vermelho por passar de 48h na semana, linha tracejada da média de 34,8h e a faixa da sirene com a lacuna de 12h](assets/grafico.svg)

## A semana de exemplo

`bin/ara455 demo` analisa uma semana determinística (segunda
2026-01-05 08:00 UTC a segunda 2026-01-12 08:00 UTC), turnos de
12h dia/noite, cinco pessoas — com os problemas plantados de
propósito. Os mesmos 15 turnos vivem repartidos em
[`exemplo/`](exemplo/) nos três formatos (`escala.json`,
`plantao-reforco.csv`, `plantao.ics`), e um teste garante que
`scan exemplo` reproduz a demonstração número a número:

- **5 pessoas, 15 turnos, 174h-pessoa** num período de 168h;
- **cobertura de 92,86%** (156h cobertas) — a **noite de quinta**
  (2026-01-08 20:00 → 2026-01-09 08:00) está descoberta: 12h de
  lacuna, sirene ligada;
- **18h em dobro**: sábado de dia (Bruno + Elisa, 12h) e domingo
  de manhã (Carla + Ana, 6h); pico de 2 pessoas simultâneas;
- **Ana: 54h** (31,03% do total), 24h à noite (44,4%), 18h em fim
  de semana — sobrecarga semanal, noite demais e **descanso
  zero** no domingo (sai às 08:00 do plantão de sábado à noite e
  entra às 08:00 no reforço);
- Bruno e Carla com 36h, Diego e Elisa com 24h; média de 34,8h,
  mediana de 36h, **Gini de 0,1655**, razão máx/mín de 2,25×;
- **próxima sugerida: Elisa** — empata com Diego em 30 pontos de
  rodízio, mas descansou 36h desde o último turno, contra 0h dele
  (que fecha a semana). Fila completa:
  Elisa → Diego → Bruno → Carla → Ana.

## Uso

Requer Node.js 22 ou mais novo. Sem `npm install`: não há
dependências.

```sh
bin/ara455 demo               # semana de exemplo embutida
bin/ara455 scan <pasta>       # escala na pasta (recursivo)
bin/ara455 scan <pasta> --json
bin/ara455 serve              # quadro web em http://127.0.0.1:4550
bin/ara455 grafico            # imprime assets/grafico.svg (determinístico)
bin/ara455 help
```

Também dá para apontar `scan` direto para um arquivo
(`bin/ara455 scan escala.json`). Códigos de saída do `scan`: **0**
sem avisos graves, **1** com lacuna, sobrecarga semanal, descanso
curto ou sobreposição própria (dá para usar como trava em CI da
escala), **2** uso incorreto ou pasta ilegível.

### Interface web e API JSON

`bin/ara455 serve [porta]` escuta **somente em 127.0.0.1**
(padrão: porta 4550). O quadro de fábrica mostra a esteira de
cobertura, os cartões de ponto clicáveis (ficha completa da
pessoa), a grade dia/noite da semana, os avisos pregados na
cortiça, a fila do rodízio e a portaria para analisar outra pasta
ou colar turnos em JSON — sem CDN, só fontes do sistema.

| Rota | Método | Resposta |
|---|---|---|
| `/` | GET | o quadro de turnos (HTML) |
| `/api/saude` | GET | `{"ok":true,"servico":"ara455-turno"}` |
| `/api/exemplo` | GET | os 15 turnos do exemplo |
| `/api/relatorio` | GET | relatório completo do exemplo |
| `/api/pessoa?nome=Ana` | GET | cartão de ponto da pessoa (400 sem `nome`, 404 se não está no exemplo) |
| `/api/analisar` | POST | `{"turnos":[...]}` ou `{"arquivos":[{"caminho":"escala.json","conteudo":"..."}]}` → relatório |
| `/api/varrer` | POST | `{"pasta":"/caminho"}` → relatório da pasta |

Corpo inválido ou escala sem turno válido responde **400**, rota
desconhecida **404** e método errado **405**, sempre em JSON com
`{"erro": "..."}`.

## Privacidade

- **100% local:** a análise roda na sua máquina; o servidor escuta
  só em `127.0.0.1` e a interface não carrega nada de fora (sem
  CDN, sem fontes remotas, sem analytics).
- A varredura lê **apenas** arquivos com nome de escala nas
  extensões suportadas — o resto da pasta não é tocado — e nada é
  escrito de volta: o Turno só lê e relata.
- Nomes de pessoas aparecem só no seu terminal e no seu navegador
  local. Se for compartilhar a saída (`--json`, print), lembre que
  ela contém os nomes e horários da escala.

## Limitações

- **Não monta escala:** ele analisa a escala que existe e sugere o
  próximo pelo placar; não conhece férias, preferências, habilidades
  nem regras da sua empresa, e não gera o rodízio do mês que vem.
- **Fuso simplificado:** horário ingênuo vira UTC. Se a sua escala
  é escrita em horário local sem fuso, os rótulos de noite/fim de
  semana podem deslocar — prefira gravar com `Z` ou `±hh:mm`.
- **Sem feriados nem calendário:** sábado e domingo contam como
  fim de semana; feriado na terça é dia comum para ele.
- **Cobertura é do período inteiro:** o percentual cobre do
  primeiro ao último turno do arquivo; se a escala só deveria
  cobrir o horário comercial, as madrugadas fora dela contam como
  lacuna. Recorte o arquivo ao período que importa.
- **ICS básico:** eventos recorrentes (`RRULE`) não são expandidos;
  exporte a escala já expandida do seu calendário.
- Os limiares (48h/semana, 40% de noite, 12h de descanso) são
  referências para conversa, não aconselhamento trabalhista nem
  médico.

## Estrutura

```
bin/ara455            lançador (sh → node src/main.ts)
src/escala.ts         núcleo: parsers JSON/CSV/ICS e a análise
src/exemplo.ts        semana de exemplo determinística
src/varredura.ts      coleta dos arquivos de escala da pasta
src/grafico.ts        assets/grafico.svg determinístico
src/servidor.ts       quadro web + API JSON em 127.0.0.1:4550
src/main.ts           CLI demo/scan/serve/grafico/help
exemplo/              os 15 turnos em JSON + CSV + ICS
tests/                node --test (núcleo, servidor, gráfico)
tools/gerar_assets.py gera print.png e demo.gif (Pillow, 820×460)
assets/               logo.svg, grafico.svg, print.png, demo.gif
```

## Testes

```sh
node --test tests/*.test.ts   # ou: make test
```

22 testes: os números-âncora do exemplo conferidos à mão, os três
parsers (aliases, CSV com `;` e aspas, ICS com `ATTENDEE`/`DURATION`),
horários ingênuos e com fuso, entradas inválidas, sobreposição
própria, Gini zero no rodízio perfeito, a varredura restrita a
nomes de escala, a API JSON inteira (200/400/404/405) em porta
efêmera e o `grafico.svg` reproduzido byte a byte.

## Licença

MIT — veja [LICENSE](LICENSE).
