// main.ts — CLI do ARA 455 Turno.
//
//   bin/ara455 demo            analisa a semana de exemplo embutida
//   bin/ara455 scan <pasta>    analisa a escala numa pasta local
//   bin/ara455 serve [porta]   quadro web em 127.0.0.1:4550
//   bin/ara455 grafico         imprime o SVG determinístico
//   bin/ara455 help            esta ajuda
//
// Tudo local: nenhum nome da escala sai da máquina.

import { analisar, coletarDeArquivos } from "./escala.ts";
import type { Relatorio } from "./escala.ts";
import { coletaDoExemplo } from "./exemplo.ts";
import { coletarArquivos } from "./varredura.ts";
import { gerarGrafico } from "./grafico.ts";
import { servir, PORTA_PADRAO } from "./servidor.ts";

const VERSAO = "1.0.0";

const AJUDA = `ARA 455 · Turno ${VERSAO}
Quem bate o ponto, quem cobre a noite.

Análise de escalas de plantão (on-call) a partir de arquivos locais
em TypeScript (Node 22+, zero dependências): lê arquivos com
escala/turno/plantao/oncall/roster/schedule no nome, em .json, .csv
ou .ics, e aponta cobertura, lacunas, sobreposições, sobrecarga,
descanso curto e o rodízio justo (quem deveria ser o próximo).
Nada é enviado a serviço nenhum — a análise roda só nesta máquina.

Uso:
  bin/ara455 demo              semana de exemplo embutida
  bin/ara455 scan <pasta>      escala na pasta (recursivo)
  bin/ara455 scan <pasta> --json
                               o mesmo, em JSON
  bin/ara455 serve [porta]     quadro web em http://127.0.0.1:${PORTA_PADRAO}
  bin/ara455 grafico           imprime assets/grafico.svg (determinístico)
  bin/ara455 help              esta ajuda
  bin/ara455 --version         versão

Códigos de saída do scan: 0 sem avisos graves, 1 com lacuna,
sobrecarga semanal, descanso curto ou sobreposição própria,
2 uso incorreto ou pasta ilegível.
Horários sem fuso são lidos como UTC; noite = 22h–06h.
`;

const GRAVES = new Set([
  "lacuna", "sobrecarga-semanal", "descanso-curto", "sobreposicao-propria",
]);

function num(valor: number): string {
  return String(valor).replace(".", ",");
}

export function formatarRelatorio(relatorio: Relatorio, titulo: string): string {
  const linhas: string[] = [];
  linhas.push(titulo);
  linhas.push("=".repeat(titulo.length));
  const r = relatorio.resumo;
  linhas.push(
    `Período: ${relatorio.periodo.inicio} → ${relatorio.periodo.fim} ` +
      `(${num(relatorio.periodo.horas)}h) · ${r.pessoas} pessoa(s) · ` +
      `${r.turnos} turno(s) · ${num(r.horasPessoa)}h-pessoa`,
  );
  linhas.push(
    `Cobertura: ${num(relatorio.cobertura.percentual)}% ` +
      `(${num(relatorio.cobertura.horasCobertas)}h cobertas, ` +
      `${num(relatorio.cobertura.horasDescobertas)}h descobertas, ` +
      `${num(relatorio.cobertura.horasSobrepostas)}h com 2+ pessoas, ` +
      `pico de ${relatorio.cobertura.picoSimultaneo} simultânea(s))`,
  );
  linhas.push("");
  linhas.push("Cartões de ponto (quem fez mais primeiro):");
  for (const p of relatorio.pessoas) {
    linhas.push(
      `  ${p.nome} (${p.equipes.join(", ")}): ${num(p.horas)}h ` +
        `(${num(p.participacao)}%) em ${p.turnos} turno(s) · ` +
        `noite ${num(p.horasNoite)}h · fim de semana ${num(p.horasFimDeSemana)}h · ` +
        `maior semana ${num(p.maiorSemanaHoras)}h · ` +
        `menor descanso ${p.menorDescansoHoras === null ? "—" : num(p.menorDescansoHoras) + "h"}`,
    );
  }
  linhas.push("");
  if (relatorio.lacunas.length > 0) {
    linhas.push("Lacunas (sirene ligada):");
    for (const lacuna of relatorio.lacunas) {
      linhas.push(`  ${lacuna.inicio} → ${lacuna.fim} (${num(lacuna.horas)}h sem ninguém)`);
    }
    linhas.push("");
  }
  if (relatorio.sobreposicoes.length > 0) {
    linhas.push("Sobreposições (2+ ao mesmo tempo):");
    for (const seg of relatorio.sobreposicoes) {
      linhas.push(
        `  ${seg.inicio} → ${seg.fim} (${num(seg.horas)}h): ${seg.pessoas.join(" + ")}`,
      );
    }
    linhas.push("");
  }
  linhas.push("Avisos do quadro:");
  if (relatorio.avisos.length === 0) {
    linhas.push("  Quadro limpo: cobertura cheia, descanso respeitado e rodízio equilibrado.");
  }
  for (const aviso of relatorio.avisos) {
    linhas.push(`  [${aviso.tipo}] ${aviso.mensagem}`);
  }
  linhas.push("");
  const rodizio = relatorio.rodizio;
  linhas.push(
    `Rodízio justo: média ${num(rodizio.mediaHoras)}h · mediana ` +
      `${num(rodizio.medianaHoras)}h · Gini ${num(rodizio.gini)}` +
      (rodizio.razaoMaxMin === null ? "" : ` · razão máx/mín ${num(rodizio.razaoMaxMin)}×`),
  );
  linhas.push(`Fila do próximo plantão: ${rodizio.ranking.join(" → ")}`);
  linhas.push(`Próximo sugerido: ${rodizio.proximoSugerido ?? "—"} — ${rodizio.motivo}`);
  return linhas.join("\n") + "\n";
}

function principal(argv: string[]): number {
  const [comando, ...resto] = argv;
  if (
    comando === undefined || comando === "help" ||
    comando === "--help" || comando === "-h"
  ) {
    process.stdout.write(AJUDA);
    return 0;
  }
  if (comando === "--version" || comando === "-v") {
    console.log(`ara455-turno ${VERSAO}`);
    return 0;
  }
  if (comando === "demo") {
    const relatorio = analisar(coletaDoExemplo());
    process.stdout.write(
      formatarRelatorio(relatorio, "ARA 455 Turno — semana de exemplo"),
    );
    return 0;
  }
  if (comando === "scan") {
    const json = resto.includes("--json");
    const pasta = resto.find((arg) => !arg.startsWith("--"));
    if (!pasta) {
      console.error("uso: bin/ara455 scan <pasta> [--json]");
      return 2;
    }
    try {
      const arquivos = coletarArquivos(pasta);
      if (arquivos.length === 0) {
        console.error(
          `nenhum arquivo de escala (escala/turno/plantao/oncall/roster/schedule em .json/.csv/.ics) encontrado em ${pasta}`,
        );
        return 2;
      }
      const relatorio = analisar(coletarDeArquivos(arquivos));
      if (json) console.log(JSON.stringify(relatorio, null, 2));
      else {
        process.stdout.write(formatarRelatorio(relatorio, `ARA 455 Turno — ${pasta}`));
      }
      return relatorio.avisos.some((a) => GRAVES.has(a.tipo)) ? 1 : 0;
    } catch (erro) {
      console.error(erro instanceof Error ? erro.message : "pasta ilegível");
      return 2;
    }
  }
  if (comando === "grafico") {
    process.stdout.write(gerarGrafico());
    return 0;
  }
  if (comando === "serve") {
    const porta = resto[0] === undefined ? PORTA_PADRAO : Number(resto[0]);
    if (!Number.isInteger(porta) || porta < 0 || porta > 65535) {
      console.error("uso: bin/ara455 serve [porta]");
      return 2;
    }
    servir(porta);
    return 0;
  }
  console.error(`comando desconhecido: ${comando}\n`);
  process.stderr.write(AJUDA);
  return 2;
}

const executadoDireto =
  process.argv[1] !== undefined &&
  import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "");
if (executadoDireto) {
  process.exitCode = principal(process.argv.slice(2));
}
