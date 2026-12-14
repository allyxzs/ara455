// servidor.ts — interface web local e API JSON do ARA 455 Turno.
//
// Escuta somente em 127.0.0.1: a escala da sua equipe nunca sai da
// máquina. A interface é um quadro de turnos de fábrica: parede de
// tijolos pintada de verde industrial, placa de esmalte com o
// relógio de ponto e a sirene (que acende quando há lacuna),
// cartões de ponto pendurados por pessoa, grade dia/noite da
// semana, faixa de cobertura e a portaria onde você aponta a pasta
// da escala ou cola os turnos. Fontes do sistema, sem CDN.

import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { analisar, coletarDeArquivos, coletarDeLista } from "./escala.ts";
import type { ArquivoBruto, Relatorio } from "./escala.ts";
import { coletaDoExemplo, TURNOS_EXEMPLO } from "./exemplo.ts";
import { coletarArquivos } from "./varredura.ts";

export const PORTA_PADRAO = 4550;
const LIMITE_CORPO = 2 * 1024 * 1024;

function pagina(): string {
  const exemplo = analisar(coletaDoExemplo());
  const dados = JSON.stringify(exemplo).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ARA 455 Turno — quadro de plantão da sua equipe</title>
<style>
  * { box-sizing: border-box; }
  body { margin:0; color:#26302a; line-height:1.5;
         font-family: Arial, Helvetica, sans-serif;
         background-color:#cfd4c9;
         background-image:
           linear-gradient(rgba(70,80,70,.20) 2px, transparent 2px),
           linear-gradient(90deg, rgba(70,80,70,.20) 2px, transparent 2px),
           linear-gradient(90deg, rgba(70,80,70,.14) 2px, transparent 2px);
         background-size:96px 40px, 96px 40px, 96px 40px;
         background-position:0 0, 0 0, 48px 20px; }
  :focus-visible { outline:3px solid #c0392b; outline-offset:2px; }
  .quadro { max-width:1080px; margin:0 auto; padding:26px 18px 48px; }

  /* Placa de esmalte verde industrial, parafusada na parede. */
  .placa { position:relative; background:#1d4d3b; color:#fff;
    border:5px solid #f4efe3; border-radius:6px;
    box-shadow:0 6px 0 rgba(29,77,59,.4); padding:20px 26px;
    display:flex; align-items:center; gap:24px; flex-wrap:wrap; }
  .placa::before, .placa::after { content:""; position:absolute; top:10px;
    width:12px; height:12px; border-radius:50%;
    background:radial-gradient(circle at 35% 35%, #f4efe3, #8a948a 72%); }
  .placa::before { left:10px; } .placa::after { right:10px; }
  .numero { flex:0 0 auto; background:#d9a441; color:#1d4d3b; font-weight:bold;
    font-size:1.7rem; letter-spacing:.1em; padding:10px 14px; border-radius:4px;
    border:3px solid #f4efe3; transform:rotate(-2deg); }
  .placa h1 { margin:0; font-size:clamp(1.8rem,4.6vw,2.8rem);
    letter-spacing:.05em; text-transform:uppercase; line-height:1.05; }
  .placa .slogan { margin:5px 0 0; color:#cfe3d6; font-size:1.1rem; }
  .placa .linha-info { margin:2px 0 0; color:#9fc3ab; font-size:.92rem;
    letter-spacing:.14em; text-transform:uppercase; }

  /* Relógio de ponto e sirene, lado a lado na placa. */
  .instrumentos { margin-left:auto; display:flex; align-items:center; gap:22px; }
  .relogio { text-align:center; }
  .relogio svg { display:block; }
  .relogio .digital { font-family:"DejaVu Sans Mono", Consolas, monospace;
    font-size:.95rem; color:#ffe9b8; letter-spacing:.12em; margin-top:2px; }
  .sirene { text-align:center; }
  .sirene .cupula { width:52px; height:38px; margin:0 auto;
    background:radial-gradient(circle at 38% 28%, #ff9d8a, #c0392b 62%, #7a1f16);
    border-radius:26px 26px 6px 6px; border:3px solid #f4efe3; }
  .sirene .base { width:64px; height:10px; margin:2px auto 0; background:#26302a;
    border-radius:3px; }
  .sirene .rotulo { font-size:.78rem; letter-spacing:.16em; text-transform:uppercase;
    color:#cfe3d6; margin-top:5px; }
  .sirene.acesa .cupula { animation:piscar 1s steps(2, start) infinite; }
  @keyframes piscar { 50% { filter:brightness(1.65); } }
  @media (prefers-reduced-motion: reduce) {
    .sirene.acesa .cupula { animation:none; filter:brightness(1.4); }
  }

  /* Faixa de cobertura: a semana como uma esteira. */
  .esteira { margin-top:24px; background:#f4efe3; border:4px solid #1d4d3b;
    border-radius:4px; box-shadow:0 5px 0 rgba(29,77,59,.35); padding:14px 18px 16px; }
  .esteira h2, .grade h2, .avisos h2, .rodizio h2 { margin:0 0 10px; font-size:1.02rem;
    letter-spacing:.16em; text-transform:uppercase; color:#1d4d3b; }
  #faixa { display:flex; height:34px; border:3px solid #26302a; border-radius:3px;
    overflow:hidden; background:#fff; }
  #faixa .trecho-coberto { background:#2e7d5b; }
  #faixa .trecho-duplo { background:#d9a441; }
  #faixa .trecho-lacuna { background:repeating-linear-gradient(45deg,#c0392b 0 9px,#f4efe3 9px 15px); }
  .esteira .legenda { display:flex; flex-wrap:wrap; gap:8px 22px; margin-top:9px;
    font-size:.93rem; color:#43524a; }
  .esteira .amostra { display:inline-block; width:22px; height:13px; margin-right:7px;
    border:2px solid #26302a; vertical-align:-2px; }

  /* Cartões de ponto pendurados no escaninho. */
  .escaninho { margin-top:24px; }
  .escaninho h2 { margin:0 0 12px; font-size:1.02rem; letter-spacing:.16em;
    text-transform:uppercase; color:#1d4d3b; }
  .cartoes { display:grid; grid-template-columns:repeat(auto-fit,minmax(188px,1fr));
    gap:16px; }
  .cartao { position:relative; background:#fdf8ea; border:2px solid #cbbd93;
    border-radius:3px; padding:26px 14px 14px; cursor:pointer; text-align:left;
    font:inherit; color:inherit; box-shadow:0 4px 0 rgba(70,80,70,.3); width:100%; }
  .cartao::before { content:""; position:absolute; top:8px; left:50%;
    transform:translateX(-50%); width:14px; height:14px; border-radius:50%;
    background:#cfd4c9; border:2px solid #cbbd93; }
  .cartao:hover, .cartao.selecionado { border-color:#1d4d3b; }
  .cartao .nome { font-weight:bold; font-size:1.22rem; letter-spacing:.03em;
    text-transform:uppercase; }
  .cartao .equipe { color:#7a6a3f; font-size:.85rem; letter-spacing:.1em;
    text-transform:uppercase; }
  .cartao .barra { height:15px; border:2px solid #26302a; margin:11px 0 7px;
    display:flex; overflow:hidden; background:#fff; }
  .cartao .barra .dia { background:#2e7d5b; }
  .cartao .barra .noite { background:#1c2f57; }
  .cartao .barra .estouro { background:#c0392b; }
  .cartao .linhas { font-family:"DejaVu Sans Mono", Consolas, monospace;
    font-size:.88rem; color:#43524a; }
  .cartao .carimbo { position:absolute; top:44px; right:8px; transform:rotate(9deg);
    border:3px solid #c0392b; color:#c0392b; font-weight:bold; font-size:.8rem;
    letter-spacing:.12em; padding:2px 7px; border-radius:3px; text-transform:uppercase;
    background:rgba(253,248,234,.75); }
  .cartao .carimbo.proximo { border-color:#2e7d5b; color:#2e7d5b; transform:rotate(-7deg); }

  /* Grade dia/noite da semana. */
  .grade { margin-top:24px; background:#f4efe3; border:4px solid #1d4d3b;
    border-radius:4px; box-shadow:0 5px 0 rgba(29,77,59,.35); padding:14px 18px 16px;
    overflow-x:auto; }
  .grade table { border-collapse:collapse; width:100%; min-width:640px; }
  .grade th, .grade td { border:2px solid #b9c2b2; padding:8px 10px; text-align:left;
    font-size:.96rem; }
  .grade th { background:#1d4d3b; color:#fff; letter-spacing:.06em; }
  .grade td.noite { background:#e4e9f4; }
  .grade td.lacuna { background:repeating-linear-gradient(45deg,#f6d5cf 0 9px,#fdf8ea 9px 15px);
    color:#7a1f16; font-weight:bold; }
  .grade .nota { color:#43524a; font-size:.9rem; margin:9px 0 0; }

  /* Avisos pregados no quadro de cortiça. */
  .avisos { margin-top:24px; background:#e8dcc0; border:6px solid #8a6d3b;
    border-radius:4px; padding:14px 20px 16px; box-shadow:0 5px 0 rgba(70,80,70,.35); }
  .avisos h2 { color:#6b5220; }
  .avisos ul { margin:0; padding-left:22px; }
  .avisos li { margin:5px 0; }
  .avisos .tudo-certo { color:#1d4d3b; font-weight:bold; }

  /* Ficha da pessoa selecionada e rodízio. */
  .ficha { margin-top:24px; background:#fdf8ea; border:3px solid #cbbd93;
    border-radius:4px; padding:0 0 16px; box-shadow:0 4px 0 rgba(70,80,70,.3); }
  .ficha .cabecalho { background:#1d4d3b; color:#fff; padding:11px 20px;
    font-size:1.35rem; font-weight:bold; letter-spacing:.04em; text-transform:uppercase; }
  .ficha .cabecalho small { color:#cfe3d6; font-size:.92rem; font-weight:normal;
    text-transform:none; letter-spacing:0; }
  .ficha p { margin:11px 20px 0; }
  .ficha .rotulo { font-weight:bold; color:#1d4d3b; text-transform:uppercase;
    letter-spacing:.09em; font-size:.83rem; }
  .rodizio { margin-top:24px; background:#f4efe3; border:4px solid #d9a441;
    border-radius:4px; padding:14px 20px 16px; box-shadow:0 5px 0 rgba(138,100,20,.35); }
  .rodizio .fila { display:flex; flex-wrap:wrap; align-items:center; gap:10px;
    font-size:1.05rem; }
  .rodizio .posicao { background:#1d4d3b; color:#fff; border-radius:50%;
    width:28px; height:28px; display:inline-grid; place-items:center;
    font-weight:bold; font-size:.9rem; }
  .rodizio .seta { color:#8a6414; font-weight:bold; }

  /* Portaria: apontar a pasta ou colar os turnos. */
  .portaria { margin-top:26px; background:#26302a; color:#f4efe3; border-radius:6px;
    border:5px solid #f4efe3; box-shadow:0 6px 0 rgba(38,48,42,.4); padding:20px 24px 24px; }
  .portaria h2 { margin:0 0 4px; letter-spacing:.16em; text-transform:uppercase;
    font-size:1.05rem; color:#d9a441; }
  .portaria p { color:#c9d2c6; margin:4px 0 14px; }
  .portaria label { display:block; font-weight:bold; margin:14px 0 6px; }
  .portaria input[type="text"], .portaria textarea { width:100%; padding:11px 13px;
    border:3px solid #7d8b7f; border-radius:4px; font-size:1rem; background:#fdf8ea;
    color:#26302a; font-family:"DejaVu Sans Mono", Consolas, monospace; }
  .portaria textarea { min-height:104px; }
  .botoes { display:flex; flex-wrap:wrap; gap:12px; margin-top:16px; }
  button.acao { font:inherit; font-weight:bold; cursor:pointer; border-radius:4px;
    padding:12px 22px; border:3px solid #f4efe3; background:#c0392b; color:#fff;
    letter-spacing:.05em; text-transform:uppercase; }
  button.acao.secundario { background:#f4efe3; color:#26302a; }
  button.acao:hover { filter:brightness(1.12); }
  #status { min-height:1.5em; margin-top:12px; color:#ffe9b8; font-weight:bold; }
  footer { margin-top:26px; color:#43524a; font-size:.95rem; text-align:center; }
</style>
</head>
<body>
<div class="quadro">
  <header class="placa">
    <div class="numero" aria-hidden="true">455</div>
    <div>
      <h1>Quadro de Turnos</h1>
      <p class="slogan">Quem bate o ponto, quem cobre a noite.</p>
      <p class="linha-info">ARA 455 · análise de plantão · 100% local</p>
    </div>
    <div class="instrumentos">
      <div class="relogio" aria-hidden="true">
        <svg width="86" height="86" viewBox="0 0 86 86">
          <circle cx="43" cy="43" r="40" fill="#fdf8ea" stroke="#26302a" stroke-width="5"/>
          <g stroke="#26302a" stroke-width="3">
            <line x1="43" y1="7" x2="43" y2="14"/><line x1="43" y1="72" x2="43" y2="79"/>
            <line x1="7" y1="43" x2="14" y2="43"/><line x1="72" y1="43" x2="79" y2="43"/>
          </g>
          <line id="ponteiro-hora" x1="43" y1="43" x2="43" y2="24" stroke="#26302a" stroke-width="5" stroke-linecap="round"/>
          <line id="ponteiro-minuto" x1="43" y1="43" x2="43" y2="15" stroke="#1d4d3b" stroke-width="3.5" stroke-linecap="round"/>
          <line id="ponteiro-segundo" x1="43" y1="50" x2="43" y2="13" stroke="#c0392b" stroke-width="1.8"/>
          <circle cx="43" cy="43" r="4" fill="#c0392b"/>
        </svg>
        <div class="digital" id="relogio-digital">--:--:--</div>
      </div>
      <div class="sirene" id="sirene">
        <div class="cupula"></div>
        <div class="base"></div>
        <div class="rotulo" id="sirene-rotulo">sem lacuna</div>
      </div>
    </div>
  </header>

  <section class="esteira" aria-label="Faixa de cobertura do período">
    <h2>Esteira de cobertura — <span id="titulo-periodo">semana de exemplo</span></h2>
    <div id="faixa" role="img" aria-label="Faixa proporcional do período: trechos cobertos, duplos e lacunas"></div>
    <div class="legenda" id="legenda-faixa"></div>
  </section>

  <section class="escaninho" aria-label="Cartões de ponto por pessoa">
    <h2>Escaninho — cartões de ponto (clique para a ficha)</h2>
    <div class="cartoes" id="cartoes"></div>
  </section>

  <section class="grade" aria-label="Grade dia e noite">
    <h2>Grade da semana — dia 08h–20h · noite 20h–08h</h2>
    <div id="grade"></div>
    <p class="nota">A grade mostra quem se sobrepõe a cada janela dia/noite (UTC);
    os números exatos estão nos cartões e nos avisos.</p>
  </section>

  <section class="avisos" aria-label="Avisos pregados no quadro">
    <h2>Avisos do quadro</h2>
    <div id="avisos" aria-live="polite"></div>
  </section>

  <section class="ficha" aria-label="Ficha da pessoa selecionada">
    <div class="cabecalho" id="ficha-nome">Selecione um cartão</div>
    <div id="ficha-corpo"><p>Clique num cartão de ponto para ver a ficha completa.</p></div>
  </section>

  <section class="rodizio" aria-label="Rodízio justo">
    <h2>Rodízio justo — fila do próximo plantão</h2>
    <div id="rodizio"></div>
  </section>

  <section class="portaria" aria-label="Portaria: analisar outra escala">
    <h2>Portaria — analisar outra escala</h2>
    <p>Aponte a pasta onde moram os arquivos da escala (a varredura roda nesta
    máquina e lê só arquivos com <code>escala</code>, <code>turno</code>,
    <code>plantao</code>, <code>oncall</code>, <code>roster</code> ou
    <code>schedule</code> no nome, em <code>.json</code>, <code>.csv</code> ou
    <code>.ics</code>), ou cole os turnos em JSON:
    <code>[{"pessoa":"Ana","inicio":"2026-01-05T20:00:00Z","fim":"2026-01-06T08:00:00Z"}]</code>.</p>
    <label for="campo-pasta">Pasta da escala</label>
    <input type="text" id="campo-pasta" placeholder="/home/voce/equipe/escalas" autocomplete="off">
    <label for="campo-turnos">Ou turnos colados (JSON)</label>
    <textarea id="campo-turnos" placeholder='[{"pessoa":"Ana","inicio":"2026-01-05 20:00","fim":"2026-01-06 08:00","equipe":"plataforma"}]'></textarea>
    <div class="botoes">
      <button type="button" class="acao" id="botao-varrer">Analisar a pasta</button>
      <button type="button" class="acao secundario" id="botao-colado">Analisar o colado</button>
      <button type="button" class="acao secundario" id="botao-exemplo">Voltar ao exemplo</button>
    </div>
    <p id="status" aria-live="polite"></p>
  </section>

  <footer>ARA 455 Turno roda só em 127.0.0.1 — nenhum nome da escala sai desta máquina.
  CLI: <code>bin/ara455 demo · scan &lt;pasta&gt; · serve · grafico</code></footer>
</div>
<script>
"use strict";
var relatorio = ${dados};
var exemplo = relatorio;
function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function num(v) { return String(Math.round(v * 100) / 100).replace(".", ","); }
function quando(iso) { return iso.slice(0, 10) + " " + iso.slice(11, 16); }
var DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function desenhar(r) {
  relatorio = r;
  // Sirene: acende se há lacuna.
  var sirene = document.getElementById("sirene");
  sirene.className = "sirene" + (r.lacunas.length > 0 ? " acesa" : "");
  document.getElementById("sirene-rotulo").textContent =
    r.lacunas.length > 0 ? r.lacunas.length + " lacuna(s)!" : "sem lacuna";

  // Faixa de cobertura: segmentos proporcionais ao período.
  var inicio = Date.parse(r.periodo.inicio), fim = Date.parse(r.periodo.fim);
  var marcas = {};
  marcas[inicio] = true; marcas[fim] = true;
  r.lacunas.concat(r.sobreposicoes).forEach(function (s) {
    marcas[Date.parse(s.inicio)] = true; marcas[Date.parse(s.fim)] = true;
  });
  var pontos = Object.keys(marcas).map(Number).sort(function (a, b) { return a - b; });
  function dentro(lista, a, b) {
    return lista.some(function (s) { return Date.parse(s.inicio) <= a && Date.parse(s.fim) >= b; });
  }
  var faixa = "";
  for (var i = 0; i < pontos.length - 1; i++) {
    var a = pontos[i], b = pontos[i + 1];
    var pct = ((b - a) / (fim - inicio)) * 100;
    var classe = dentro(r.lacunas, a, b) ? "trecho-lacuna"
      : dentro(r.sobreposicoes, a, b) ? "trecho-duplo" : "trecho-coberto";
    faixa += '<div class="' + classe + '" style="width:' + pct + '%" title="' +
      esc(new Date(a).toISOString()) + " → " + esc(new Date(b).toISOString()) + '"></div>';
  }
  document.getElementById("faixa").innerHTML = faixa;
  document.getElementById("legenda-faixa").innerHTML =
    "<span><span class='amostra' style='background:#2e7d5b'></span>coberto</span>" +
    "<span><span class='amostra' style='background:#d9a441'></span>duplo (2+ pessoas, " + num(r.cobertura.horasSobrepostas) + "h)</span>" +
    "<span><span class='amostra' style='background:repeating-linear-gradient(45deg,#c0392b 0 6px,#f4efe3 6px 10px)'></span>lacuna (" + num(r.cobertura.horasDescobertas) + "h)</span>" +
    "<span>" + esc(quando(r.periodo.inicio)) + " → " + esc(quando(r.periodo.fim)) +
    " UTC · cobertura de " + num(r.cobertura.percentual) + "%</span>";

  // Cartões de ponto.
  var maxHoras = Math.max.apply(null, r.pessoas.map(function (p) { return p.horas; }).concat([1]));
  document.getElementById("cartoes").innerHTML = r.pessoas.map(function (p) {
    var estouro = p.maiorSemanaHoras > 48;
    var largura = (p.horas / maxHoras) * 100;
    var noitePct = p.horas > 0 ? (p.horasNoite / p.horas) * 100 : 0;
    var carimbo = estouro ? '<span class="carimbo">sobrecarga</span>'
      : (r.rodizio.proximoSugerido === p.nome ? '<span class="carimbo proximo">próximo</span>' : "");
    return '<button type="button" class="cartao" data-nome="' + esc(p.nome) + '">' + carimbo +
      '<div class="nome">' + esc(p.nome) + '</div>' +
      '<div class="equipe">' + esc(p.equipes.join(", ")) + " · " + p.turnos + " turno(s)</div>" +
      '<div class="barra" style="width:' + largura + '%">' +
      '<div class="' + (estouro ? "estouro" : "dia") + '" style="width:' + (100 - noitePct) + '%"></div>' +
      '<div class="noite" style="width:' + noitePct + '%"></div></div>' +
      '<div class="linhas">' + num(p.horas) + "h (" + num(p.participacao) + "%)<br>" +
      "noite " + num(p.horasNoite) + "h · fds " + num(p.horasFimDeSemana) + "h<br>" +
      "descanso mín. " + (p.menorDescansoHoras === null ? "—" : num(p.menorDescansoHoras) + "h") + "</div></button>";
  }).join("");
  document.querySelectorAll(".cartao").forEach(function (el) {
    el.addEventListener("click", function () { mostrarFicha(el.getAttribute("data-nome")); });
  });

  // Grade dia/noite.
  var diaMs = 24 * 3600 * 1000;
  var primeiroDia = Math.floor(inicio / diaMs) * diaMs;
  var linhas = "";
  for (var d = primeiroDia; d + 8 * 3600 * 1000 < fim; d += diaMs) {
    var data = new Date(d);
    function janela(a, b) {
      var nomes = [];
      r.turnos.forEach(function (t) {
        if (Date.parse(t.inicio) < b && Date.parse(t.fim) > a && nomes.indexOf(t.pessoa) < 0) {
          nomes.push(t.pessoa);
        }
      });
      return nomes;
    }
    var dia = janela(d + 8 * 3600 * 1000, d + 20 * 3600 * 1000);
    var noite = janela(d + 20 * 3600 * 1000, d + 32 * 3600 * 1000);
    function celula(nomes, classe) {
      return nomes.length === 0
        ? '<td class="lacuna">NINGUÉM</td>'
        : '<td class="' + classe + '">' + nomes.map(esc).join(" + ") + "</td>";
    }
    linhas += "<tr><td><strong>" + DIAS[data.getUTCDay()] + "</strong> " +
      data.toISOString().slice(0, 10) + "</td>" + celula(dia, "dia") + celula(noite, "noite") + "</tr>";
  }
  document.getElementById("grade").innerHTML =
    "<table><thead><tr><th>Dia (UTC)</th><th>Dia 08h–20h</th><th>Noite 20h–08h</th></tr></thead><tbody>" +
    linhas + "</tbody></table>";

  // Avisos.
  document.getElementById("avisos").innerHTML = r.avisos.length === 0
    ? '<p class="tudo-certo">Quadro limpo: cobertura cheia, descanso respeitado e rodízio equilibrado.</p>'
    : "<ul>" + r.avisos.map(function (a) { return "<li>" + esc(a.mensagem) + "</li>"; }).join("") + "</ul>";

  // Rodízio.
  document.getElementById("rodizio").innerHTML =
    '<div class="fila">' + r.rodizio.ranking.map(function (nome, i) {
      return '<span><span class="posicao">' + (i + 1) + "</span> " + esc(nome) + "</span>" +
        (i < r.rodizio.ranking.length - 1 ? '<span class="seta">→</span>' : "");
    }).join("") + "</div>" +
    "<p>" + esc(r.rodizio.motivo) + " Média de " + num(r.rodizio.mediaHoras) +
    "h, mediana de " + num(r.rodizio.medianaHoras) + "h, Gini de " +
    num(r.rodizio.gini) + " (0 = igual para todos).</p>";

  if (r.pessoas.length > 0) mostrarFicha(r.pessoas[0].nome);
}

function mostrarFicha(nome) {
  var p = null;
  relatorio.pessoas.forEach(function (q) { if (q.nome === nome) p = q; });
  if (!p) return;
  document.querySelectorAll(".cartao").forEach(function (el) {
    el.classList.toggle("selecionado", el.getAttribute("data-nome") === nome);
  });
  document.getElementById("ficha-nome").innerHTML =
    esc(p.nome) + " <small>" + esc(p.equipes.join(", ")) + " · " + p.turnos + " turno(s)</small>";
  function linha(rotulo, valor) {
    return '<p><span class="rotulo">' + rotulo + ":</span> " + valor + "</p>";
  }
  var turnos = relatorio.turnos.filter(function (t) { return t.pessoa === nome; })
    .map(function (t) { return esc(quando(t.inicio)) + " → " + esc(quando(t.fim)); }).join("<br>");
  document.getElementById("ficha-corpo").innerHTML =
    linha("Horas no período", num(p.horas) + "h (" + num(p.participacao) + "% das horas-pessoa)") +
    linha("Noite / fim de semana", num(p.horasNoite) + "h à noite · " + num(p.horasFimDeSemana) + "h em sábado/domingo") +
    linha("Maior semana", num(p.maiorSemanaHoras) + "h" + (p.maiorSemanaInicio ? " (semana de " + esc(p.maiorSemanaInicio.slice(0, 10)) + ")" : "")) +
    linha("Sequência / descanso", p.sequenciaDias + " dia(s) corridos com turno · menor descanso " +
      (p.menorDescansoHoras === null ? "—" : num(p.menorDescansoHoras) + "h") +
      " · " + num(p.descansoDesdeUltimoHoras) + "h desde o último turno até o fim do período") +
    linha("Placar de rodízio", num(p.pontosRodizio) + " pontos (horas + ½ noite + ½ fim de semana)") +
    linha("Turnos (UTC)", "<br>" + turnos);
}

function status(texto) { document.getElementById("status").textContent = texto; }
function postar(url, corpo, titulo) {
  status("Batendo o ponto…");
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })
    .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, dados: d }; }); })
    .then(function (res) {
      if (!res.ok) { status("Não deu para analisar: " + (res.dados.erro || "erro desconhecido")); return; }
      document.getElementById("titulo-periodo").textContent = titulo;
      desenhar(res.dados);
      status("Quadro atualizado: " + res.dados.resumo.pessoas + " pessoa(s), " +
        res.dados.resumo.turnos + " turno(s), cobertura de " +
        num(res.dados.resumo.percentualCoberto) + "%, " + res.dados.resumo.avisos + " aviso(s).");
    })
    .catch(function (e) { status("Falha ao falar com o servidor local: " + e.message); });
}
document.getElementById("botao-varrer").addEventListener("click", function () {
  var pasta = document.getElementById("campo-pasta").value.trim();
  if (!pasta) { status("Informe a pasta da escala."); return; }
  postar("/api/varrer", { pasta: pasta }, pasta);
});
document.getElementById("botao-colado").addEventListener("click", function () {
  var turnos;
  try { turnos = JSON.parse(document.getElementById("campo-turnos").value); }
  catch (e) { status("JSON inválido: " + e.message); return; }
  postar("/api/analisar", { turnos: turnos }, "turnos colados");
});
document.getElementById("botao-exemplo").addEventListener("click", function () {
  document.getElementById("titulo-periodo").textContent = "semana de exemplo";
  desenhar(exemplo);
  status("De volta à semana de exemplo.");
});

// Relógio de ponto ao vivo (hora local de quem olha o quadro).
function girar(ponteiro, graus) {
  document.getElementById(ponteiro).setAttribute("transform", "rotate(" + graus + " 43 43)");
}
function baterRelogio() {
  var agora = new Date();
  girar("ponteiro-segundo", agora.getSeconds() * 6);
  girar("ponteiro-minuto", agora.getMinutes() * 6 + agora.getSeconds() / 10);
  girar("ponteiro-hora", (agora.getHours() % 12) * 30 + agora.getMinutes() / 2);
  document.getElementById("relogio-digital").textContent =
    agora.toTimeString().slice(0, 8);
}
baterRelogio();
setInterval(baterRelogio, 1000);
desenhar(relatorio);
</script>
</body>
</html>
`;
}

function responderJson(res: ServerResponse, status: number, dados: unknown): void {
  const corpo = JSON.stringify(dados);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(corpo),
  });
  res.end(corpo);
}

function lerCorpo(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const partes: Buffer[] = [];
    let total = 0;
    req.on("data", (parte: Buffer) => {
      total += parte.length;
      if (total > LIMITE_CORPO) {
        reject(new Error("corpo grande demais"));
        req.destroy();
        return;
      }
      partes.push(parte);
    });
    req.on("end", () => resolve(Buffer.concat(partes).toString("utf-8")));
    req.on("error", reject);
  });
}

function arquivosValidos(valor: unknown): ArquivoBruto[] | null {
  if (!Array.isArray(valor) || valor.length === 0 || valor.length > 500) return null;
  const arquivos: ArquivoBruto[] = [];
  for (const item of valor) {
    if (typeof item !== "object" || item === null) return null;
    const registro = item as Record<string, unknown>;
    if (
      typeof registro.caminho !== "string" ||
      typeof registro.conteudo !== "string" ||
      registro.caminho.trim() === ""
    ) return null;
    arquivos.push({ caminho: registro.caminho, conteudo: registro.conteudo });
  }
  return arquivos;
}

export function criarServidor(): Server {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const rota = url.pathname;
    const metodo = req.method ?? "GET";
    try {
      if (rota === "/") {
        if (metodo !== "GET") return responderJson(res, 405, { erro: "método não permitido" });
        const html = pagina();
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Length": Buffer.byteLength(html),
        });
        return res.end(html);
      }
      if (rota === "/api/saude") {
        if (metodo !== "GET") return responderJson(res, 405, { erro: "método não permitido" });
        return responderJson(res, 200, { ok: true, servico: "ara455-turno" });
      }
      if (rota === "/api/exemplo") {
        if (metodo !== "GET") return responderJson(res, 405, { erro: "método não permitido" });
        return responderJson(res, 200, { turnos: TURNOS_EXEMPLO });
      }
      if (rota === "/api/relatorio") {
        if (metodo !== "GET") return responderJson(res, 405, { erro: "método não permitido" });
        return responderJson(res, 200, analisar(coletaDoExemplo()));
      }
      if (rota === "/api/pessoa") {
        if (metodo !== "GET") return responderJson(res, 405, { erro: "método não permitido" });
        const nome = url.searchParams.get("nome");
        if (!nome) return responderJson(res, 400, { erro: "informe ?nome=<pessoa>" });
        const relatorio: Relatorio = analisar(coletaDoExemplo());
        const pessoa = relatorio.pessoas.find((p) => p.nome === nome);
        if (!pessoa) {
          return responderJson(res, 404, { erro: `pessoa não encontrada no exemplo: ${nome}` });
        }
        return responderJson(res, 200, pessoa);
      }
      if (rota === "/api/analisar" || rota === "/api/varrer") {
        if (metodo !== "POST") return responderJson(res, 405, { erro: "método não permitido" });
        let corpo: Record<string, unknown>;
        try {
          corpo = JSON.parse(await lerCorpo(req)) as Record<string, unknown>;
        } catch {
          return responderJson(res, 400, { erro: "corpo JSON inválido" });
        }
        if (rota === "/api/analisar") {
          try {
            if (Array.isArray(corpo.turnos)) {
              return responderJson(res, 200, analisar(coletarDeLista(corpo.turnos)));
            }
            const arquivos = arquivosValidos(corpo.arquivos);
            if (arquivos) {
              return responderJson(res, 200, analisar(coletarDeArquivos(arquivos)));
            }
            return responderJson(res, 400, {
              erro: 'esperado {"turnos":[...]} ou {"arquivos":[{"caminho":"escala.json","conteudo":"..."}]}',
            });
          } catch (erro) {
            return responderJson(res, 400, {
              erro: erro instanceof Error ? erro.message : "escala inválida",
            });
          }
        }
        const pasta = corpo.pasta;
        if (typeof pasta !== "string" || pasta.trim() === "") {
          return responderJson(res, 400, { erro: 'esperado {"pasta":"/caminho"}' });
        }
        try {
          const arquivos = coletarArquivos(pasta);
          if (arquivos.length === 0) {
            return responderJson(res, 400, {
              erro: `nenhum arquivo de escala (escala/turno/plantao/oncall/roster/schedule em .json/.csv/.ics) encontrado em ${pasta}`,
            });
          }
          return responderJson(res, 200, analisar(coletarDeArquivos(arquivos)));
        } catch (erro) {
          return responderJson(res, 400, {
            erro: erro instanceof Error ? erro.message : "pasta ilegível",
          });
        }
      }
      return responderJson(res, 404, { erro: `rota não encontrada: ${rota}` });
    } catch {
      return responderJson(res, 400, { erro: "requisição inválida" });
    }
  });
}

export function servir(porta: number = PORTA_PADRAO): Server {
  const servidor = criarServidor();
  servidor.listen(porta, "127.0.0.1", () => {
    console.log(`ARA 455 Turno em http://127.0.0.1:${porta} (só nesta máquina)`);
  });
  return servidor;
}
