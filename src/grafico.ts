// grafico.ts — SVG determinístico do ARA 455 Turno.
//
// Cartões de ponto em barra: horas de cada pessoa na semana de
// exemplo, com o trecho de noite hachurado em azul-marinho, a
// linha da média e a faixa da lacuna de quinta à noite. Gerado só
// dos dados do exemplo — `bin/ara455 grafico` reproduz
// assets/grafico.svg byte a byte.

import { analisar } from "./escala.ts";
import { coletaDoExemplo } from "./exemplo.ts";

function esc(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function numero(valor: number): string {
  return String(Math.round(valor * 100) / 100).replace(".", ",");
}

export function gerarGrafico(): string {
  const relatorio = analisar(coletaDoExemplo());
  const pessoas = relatorio.pessoas;
  const largura = 820;
  const margemEsq = 120;
  const margemDir = 90;
  const topo = 118;
  const alturaBarra = 34;
  const passo = 52;
  const altura = topo + pessoas.length * passo + 96;
  const maxHoras = Math.max(...pessoas.map((p) => p.horas), 1);
  const escala = (largura - margemEsq - margemDir) / maxHoras;
  const xMedia = margemEsq + relatorio.rodizio.mediaHoras * escala;

  const partes: string[] = [];
  partes.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}" role="img" aria-label="Horas de plantão por pessoa na semana de exemplo">`,
    `<rect width="${largura}" height="${altura}" fill="#f4efe3"/>`,
    // parede de fábrica: faixa verde industrial no topo
    `<rect width="${largura}" height="72" fill="#1d4d3b"/>`,
    `<rect y="72" width="${largura}" height="6" fill="#d9a441"/>`,
    `<text x="36" y="34" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="bold" fill="#ffffff">ARA 455 · Turno</text>`,
    `<text x="36" y="58" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#cfe3d6">Quem bate o ponto, quem cobre a noite — semana de exemplo (05 a 12 de janeiro de 2026, UTC)</text>`,
    `<text x="${largura - 36}" y="44" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="bold" fill="#d9a441">455</text>`,
  );

  pessoas.forEach((pessoa, i) => {
    const y = topo + i * passo;
    const larguraTotal = pessoa.horas * escala;
    const larguraNoite = pessoa.horasNoite * escala;
    const sobrecarregada = pessoa.maiorSemanaHoras > 48;
    partes.push(
      `<text x="${margemEsq - 14}" y="${y + alturaBarra / 2 + 5}" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="bold" fill="#26302a">${esc(pessoa.nome)}</text>`,
      // cartão de ponto: fundo papel com furos
      `<rect x="${margemEsq}" y="${y}" width="${Math.round(larguraTotal)}" height="${alturaBarra}" fill="${sobrecarregada ? "#c0392b" : "#2e7d5b"}"/>`,
      `<rect x="${margemEsq + Math.round(larguraTotal - larguraNoite)}" y="${y}" width="${Math.round(larguraNoite)}" height="${alturaBarra}" fill="#1c2f57"/>`,
      `<text x="${margemEsq + Math.round(larguraTotal) + 10}" y="${y + alturaBarra / 2 + 5}" font-family="Arial, Helvetica, sans-serif" font-size="15" fill="#26302a">${numero(pessoa.horas)}h (${numero(pessoa.horasNoite)}h à noite)</text>`,
    );
  });

  const yBase = topo + pessoas.length * passo;
  partes.push(
    `<line x1="${Math.round(xMedia)}" y1="${topo - 16}" x2="${Math.round(xMedia)}" y2="${yBase - 8}" stroke="#d9a441" stroke-width="3" stroke-dasharray="7 5"/>`,
    `<text x="${Math.round(xMedia)}" y="${topo - 24}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="bold" fill="#8a6414">média ${numero(relatorio.rodizio.mediaHoras)}h</text>`,
    `<rect x="36" y="${yBase + 8}" width="18" height="18" fill="#2e7d5b"/>`,
    `<text x="62" y="${yBase + 22}" font-family="Arial, Helvetica, sans-serif" font-size="13" fill="#26302a">horas de dia</text>`,
    `<rect x="176" y="${yBase + 8}" width="18" height="18" fill="#1c2f57"/>`,
    `<text x="202" y="${yBase + 22}" font-family="Arial, Helvetica, sans-serif" font-size="13" fill="#26302a">horas de noite (22h–06h)</text>`,
    `<rect x="430" y="${yBase + 8}" width="18" height="18" fill="#c0392b"/>`,
    `<text x="456" y="${yBase + 22}" font-family="Arial, Helvetica, sans-serif" font-size="13" fill="#26302a">acima de 48h na semana</text>`,
    `<text x="36" y="${yBase + 56}" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#7a1f16">Sirene: ${relatorio.resumo.lacunas} lacuna de ${numero(relatorio.resumo.horasDescobertas)}h (noite de quinta descoberta) · cobertura de ${numero(relatorio.resumo.percentualCoberto)}% · próximo sugerido: ${esc(relatorio.rodizio.proximoSugerido ?? "—")}</text>`,
    `</svg>`,
    ``,
  );
  return partes.join("\n");
}
