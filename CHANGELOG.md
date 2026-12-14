# Changelog — ARA 455 Turno

## 1.0.0 — 2026-12-14

- Primeira versão: análise de escalas de plantão (on-call) locais
  em TypeScript (Node 22+, zero dependências, sem etapa de build).
- Lê arquivos com escala/turno/plantao/oncall/roster/schedule no
  nome, em JSON (lista, objeto ou pessoas aninhadas), CSV (`,`/`;`,
  aspas, aliases com acento) e ICS (`VEVENT`, `ATTENDEE;CN`,
  `DURATION`); horários ingênuos lidos como UTC.
- Aponta cobertura e lacunas por varredura de eventos,
  sobreposições, cartão de ponto por pessoa (horas, noite, fim de
  semana, maior semana, sequência, descanso), sobrecarga semanal
  (>48h), noite demais (>40%), descanso curto (<12h), sobreposição
  própria e desigualdade (>2×), além do rodízio justo com média,
  mediana, Gini e próximo sugerido com motivo.
- CLI `bin/ara455` (`demo`, `scan <pasta> [--json]`, `serve`,
  `grafico`, `help`), API JSON local e quadro de turnos de fábrica
  em `127.0.0.1:4550`, com relógio de ponto ao vivo, sirene de
  lacuna, esteira de cobertura e cartões de ponto clicáveis.
- Exemplo embutido determinístico (semana de 05 a 12 de janeiro de
  2026: 5 pessoas, 15 turnos, 174h-pessoa, cobertura de 92,86%,
  lacuna de 12h, Ana com 54h, Elisa a próxima sugerida), repartido
  em `exemplo/` nos três formatos, e `assets/grafico.svg` gerado
  pelo código, byte a byte.
