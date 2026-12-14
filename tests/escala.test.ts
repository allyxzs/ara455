// escala.test.ts — núcleo: exemplo-âncora, parsers e regras.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  analisar, coletarDeArquivos, coletarDeLista, paraInstante,
} from "../src/escala.ts";
import { coletaDoExemplo } from "../src/exemplo.ts";
import { coletarArquivos } from "../src/varredura.ts";

const relatorioExemplo = () => analisar(coletaDoExemplo());

test("exemplo: resumo e cobertura conferem com o cálculo manual", () => {
  const r = relatorioExemplo();
  assert.deepEqual(r.resumo, {
    pessoas: 5, turnos: 15, equipes: 1, horasPessoa: 174,
    percentualCoberto: 92.86, lacunas: 1, horasDescobertas: 12, avisos: 5,
  });
  assert.equal(r.periodo.inicio, "2026-01-05T08:00:00Z");
  assert.equal(r.periodo.fim, "2026-01-12T08:00:00Z");
  assert.equal(r.periodo.horas, 168);
  assert.equal(r.cobertura.horasCobertas, 156);
  assert.equal(r.cobertura.horasSobrepostas, 18);
  assert.equal(r.cobertura.picoSimultaneo, 2);
  assert.deepEqual(r.lacunas, [{
    inicio: "2026-01-08T20:00:00Z", fim: "2026-01-09T08:00:00Z",
    horas: 12, pessoas: [],
  }]);
  assert.deepEqual(
    r.sobreposicoes.map((s) => [s.horas, s.pessoas]),
    [[12, ["Bruno", "Elisa"]], [6, ["Ana", "Carla"]]],
  );
});

test("exemplo: cartões de ponto por pessoa", () => {
  const r = relatorioExemplo();
  const por = Object.fromEntries(r.pessoas.map((p) => [p.nome, p]));
  assert.equal(por.Ana.horas, 54);
  assert.equal(por.Ana.horasNoite, 24);
  assert.equal(por.Ana.horasFimDeSemana, 18);
  assert.equal(por.Ana.participacao, 31.03);
  assert.equal(por.Ana.maiorSemanaHoras, 54);
  assert.equal(por.Ana.menorDescansoHoras, 0);
  assert.equal(por.Bruno.horas, 36);
  assert.equal(por.Carla.horasFimDeSemana, 20);
  assert.equal(por.Diego.horas, 24);
  // a noite de domingo cruza para a semana seguinte: 16h + 8h
  assert.equal(por.Diego.maiorSemanaHoras, 16);
  assert.equal(por.Elisa.horasNoite, 0);
  assert.equal(r.pessoas[0].nome, "Ana");
});

test("exemplo: avisos e rodízio justo", () => {
  const r = relatorioExemplo();
  assert.deepEqual(
    r.avisos.map((a) => a.tipo).sort(),
    ["descanso-curto", "desigualdade", "lacuna", "noite-demais", "sobrecarga-semanal"],
  );
  assert.equal(r.rodizio.mediaHoras, 34.8);
  assert.equal(r.rodizio.medianaHoras, 36);
  assert.equal(r.rodizio.gini, 0.1655);
  assert.equal(r.rodizio.razaoMaxMin, 2.25);
  // Elisa e Diego empatam em 30 pontos; Elisa descansou mais.
  assert.deepEqual(r.rodizio.ranking, ["Elisa", "Diego", "Bruno", "Carla", "Ana"]);
  assert.equal(r.rodizio.proximoSugerido, "Elisa");
});

test("scan da pasta exemplo/ reproduz a demonstração", () => {
  const pasta = new URL("../exemplo", import.meta.url).pathname;
  const arquivos = coletarArquivos(pasta);
  assert.deepEqual(
    arquivos.map((a) => a.caminho).sort(),
    ["escala.json", "plantao-reforco.csv", "plantao.ics"],
  );
  const daPasta = analisar(coletarDeArquivos(arquivos));
  const demo = relatorioExemplo();
  assert.deepEqual(daPasta.resumo, demo.resumo);
  assert.deepEqual(daPasta.pessoas, demo.pessoas);
  assert.deepEqual(daPasta.lacunas, demo.lacunas);
  assert.deepEqual(daPasta.rodizio, demo.rodizio);
});

test("JSON: lista, objeto com turnos e pessoas aninhadas, aliases", () => {
  const coleta = coletarDeArquivos([
    { caminho: "escala.json", conteudo: JSON.stringify([
      { nome: "Ana", start: "2026-02-02T08:00:00Z", end: "2026-02-02T20:00:00Z", team: "api" },
    ]) },
    { caminho: "turnos.json", conteudo: JSON.stringify({ pessoas: [
      { nome: "Bruno", equipe: "api", turnos: [
        { inicio: "2026-02-02T20:00:00Z", fim: "2026-02-03T08:00:00Z" },
      ] },
    ] }) },
  ]);
  const r = analisar(coleta);
  assert.equal(r.resumo.pessoas, 2);
  assert.equal(r.cobertura.percentual, 100);
  assert.equal(r.avisos.filter((a) => a.tipo === "lacuna").length, 0);
  assert.deepEqual(r.equipes, [{ nome: "api", pessoas: ["Ana", "Bruno"], horas: 24 }]);
});

test("CSV: ponto e vírgula, aspas e cabeçalho com acento", () => {
  const coleta = coletarDeArquivos([{
    caminho: "escala.csv",
    conteudo:
      "Responsável;Início;Fim;Equipe\n" +
      '"Ana; Maria";2026-02-02 08:00;2026-02-02 20:00;api\n' +
      "Bruno;2026-02-02 20:00;2026-02-03 08:00;api\n",
  }]);
  const r = analisar(coleta);
  assert.deepEqual(r.pessoas.map((p) => p.nome).sort(), ["Ana; Maria", "Bruno"]);
  assert.equal(r.cobertura.percentual, 100);
});

test("ICS: SUMMARY, ATTENDEE com CN e DURATION", () => {
  const coleta = coletarDeArquivos([{
    caminho: "plantao.ics",
    conteudo: [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "DTSTART:20260202T080000Z",
      "DURATION:PT12H",
      "SUMMARY:Plantão: Ana",
      "CATEGORIES:api",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "DTSTART:20260202T200000Z",
      "DTEND:20260203T080000Z",
      "SUMMARY:On-call",
      "ATTENDEE;CN=Bruno Silva:mailto:bruno@exemplo.local",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n"),
  }]);
  const r = analisar(coleta);
  assert.deepEqual(r.pessoas.map((p) => p.nome).sort(), ["Ana", "Bruno Silva"]);
  assert.equal(r.cobertura.percentual, 100);
  assert.equal(r.turnos[0].equipe, "api");
});

test("horários: ingênuo vira UTC, fuso explícito é respeitado", () => {
  assert.equal(paraInstante("2026-01-05 08:00"), Date.UTC(2026, 0, 5, 8));
  assert.equal(paraInstante("2026-01-05T08:00:00-03:00"), Date.UTC(2026, 0, 5, 11));
  assert.equal(paraInstante("20260105T080000Z"), Date.UTC(2026, 0, 5, 8));
  assert.equal(paraInstante("não é data"), null);
  assert.equal(paraInstante(42), null);
});

test("entradas inválidas viram aviso, não derrubam a análise", () => {
  const coleta = coletarDeLista([
    { pessoa: "Ana", inicio: "2026-02-02T08:00:00Z", fim: "2026-02-02T20:00:00Z" },
    { pessoa: "Bruno", inicio: "2026-02-02T20:00:00Z", fim: "2026-02-02T08:00:00Z" },
    { pessoa: "", inicio: "2026-02-02T08:00:00Z", fim: "2026-02-02T20:00:00Z" },
  ]);
  const r = analisar(coleta);
  assert.equal(r.resumo.turnos, 1);
  assert.equal(r.avisos.filter((a) => a.tipo === "entrada-invalida").length, 2);
  assert.throws(() => analisar(coletarDeLista([])), /nenhum turno válido/);
});

test("sobreposição própria e descanso curto são apontados", () => {
  const r = analisar(coletarDeLista([
    { pessoa: "Ana", inicio: "2026-02-02T08:00:00Z", fim: "2026-02-02T20:00:00Z" },
    { pessoa: "Ana", inicio: "2026-02-02T18:00:00Z", fim: "2026-02-03T06:00:00Z" },
    { pessoa: "Ana", inicio: "2026-02-03T12:00:00Z", fim: "2026-02-03T20:00:00Z" },
  ]));
  const tipos = r.avisos.map((a) => a.tipo);
  assert.ok(tipos.includes("sobreposicao-propria"));
  assert.ok(tipos.includes("descanso-curto")); // 06h → 12h = 6h
  assert.equal(r.pessoas[0].menorDescansoHoras, -2);
});

test("rodízio perfeitamente igual: Gini 0 e sem avisos", () => {
  const turnos = [];
  const nomes = ["Ana", "Bruno"];
  for (let dia = 0; dia < 4; dia++) {
    const base = Date.UTC(2026, 1, 2 + dia, 8);
    turnos.push({
      pessoa: nomes[dia % 2],
      inicio: new Date(base).toISOString(),
      fim: new Date(base + 24 * 3600_000).toISOString(),
    });
  }
  const r = analisar(coletarDeLista(turnos));
  assert.equal(r.rodizio.gini, 0);
  assert.equal(r.rodizio.razaoMaxMin, 1);
  assert.equal(r.cobertura.percentual, 100);
  assert.equal(r.avisos.length, 0);
});

test("varredura: só nomes de escala, pula node_modules e links", () => {
  const pasta = mkdtempSync(join(tmpdir(), "ara455-"));
  try {
    writeFileSync(join(pasta, "escala.json"), "[]");
    writeFileSync(join(pasta, "package.json"), "{}");
    writeFileSync(join(pasta, "notas.csv"), "a,b");
    mkdirSync(join(pasta, "node_modules"));
    writeFileSync(join(pasta, "node_modules", "escala.json"), "[]");
    mkdirSync(join(pasta, "equipe"));
    writeFileSync(join(pasta, "equipe", "oncall.ics"), "BEGIN:VCALENDAR");
    const arquivos = coletarArquivos(pasta);
    assert.deepEqual(
      arquivos.map((a) => a.caminho).sort(),
      ["equipe/oncall.ics", "escala.json"],
    );
    assert.throws(() => coletarArquivos(join(pasta, "nao-existe")), /não encontrada/);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
