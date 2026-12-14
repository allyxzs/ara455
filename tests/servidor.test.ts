// servidor.test.ts — API JSON 200/400/404/405 em porta efêmera local.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarServidor } from "../src/servidor.ts";

let servidor: Server;
let base = "";

before(async () => {
  servidor = criarServidor();
  await new Promise<void>((resolve) => servidor.listen(0, "127.0.0.1", resolve));
  const endereco = servidor.address() as AddressInfo;
  base = `http://127.0.0.1:${endereco.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => servidor.close(() => resolve()));
});

test("GET / entrega o quadro de turnos de fábrica", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /<html lang="pt-BR">/);
  assert.match(html, /<title>ARA 455 Turno/);
  assert.match(html, /Quem bate o ponto, quem cobre a noite/);
  assert.match(html, /Quadro de Turnos/);
  assert.match(html, /id="sirene"/);
  assert.match(html, /id="cartoes"/);
  assert.match(html, /Escaninho/);
  assert.doesNotMatch(html, /https?:\/\/cdn/);
  assert.doesNotMatch(html, /<link[^>]+href="http/);
});

test("GET /api/saude e /api/exemplo respondem 200", async () => {
  const saude = await fetch(base + "/api/saude");
  assert.equal(saude.status, 200);
  assert.deepEqual(await saude.json(), { ok: true, servico: "ara455-turno" });
  const exemplo = await fetch(base + "/api/exemplo");
  assert.equal(exemplo.status, 200);
  assert.equal((await exemplo.json()).turnos.length, 15);
});

test("GET /api/relatorio traz os valores-âncora do exemplo", async () => {
  const r = await fetch(base + "/api/relatorio");
  assert.equal(r.status, 200);
  const dados = await r.json();
  assert.equal(dados.resumo.pessoas, 5);
  assert.equal(dados.resumo.percentualCoberto, 92.86);
  assert.equal(dados.rodizio.proximoSugerido, "Elisa");
});

test("GET /api/pessoa: 200, 400 sem nome, 404 desconhecida", async () => {
  const ok = await fetch(base + "/api/pessoa?nome=Ana");
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).horas, 54);
  assert.equal((await fetch(base + "/api/pessoa")).status, 400);
  assert.equal((await fetch(base + "/api/pessoa?nome=Zeca")).status, 404);
});

test("POST /api/analisar com turnos colados", async () => {
  const r = await fetch(base + "/api/analisar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ turnos: [
      { pessoa: "Ana", inicio: "2026-02-02T08:00:00Z", fim: "2026-02-02T20:00:00Z" },
      { pessoa: "Bruno", inicio: "2026-02-02T20:00:00Z", fim: "2026-02-03T08:00:00Z" },
    ] }),
  });
  assert.equal(r.status, 200);
  const dados = await r.json();
  assert.equal(dados.cobertura.percentual, 100);
  assert.equal(dados.resumo.pessoas, 2);
});

test("POST /api/analisar com arquivos e corpos inválidos (400)", async () => {
  const ok = await fetch(base + "/api/analisar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ arquivos: [{
      caminho: "escala.csv",
      conteudo: "pessoa,inicio,fim\nAna,2026-02-02 08:00,2026-02-02 20:00\n",
    }] }),
  });
  assert.equal(ok.status, 200);
  const semNada = await fetch(base + "/api/analisar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  assert.equal(semNada.status, 400);
  const lixo = await fetch(base + "/api/analisar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "não é json",
  });
  assert.equal(lixo.status, 400);
  const vazio = await fetch(base + "/api/analisar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ turnos: [] }),
  });
  assert.equal(vazio.status, 400);
});

test("POST /api/varrer lê a pasta local; pasta ruim é 400", async () => {
  const pasta = mkdtempSync(join(tmpdir(), "ara455-web-"));
  try {
    writeFileSync(join(pasta, "escala.json"), JSON.stringify([
      { pessoa: "Ana", inicio: "2026-02-02T08:00:00Z", fim: "2026-02-02T20:00:00Z" },
    ]));
    const r = await fetch(base + "/api/varrer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pasta }),
    });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).resumo.turnos, 1);
    const ruim = await fetch(base + "/api/varrer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pasta: join(pasta, "nao-existe") }),
    });
    assert.equal(ruim.status, 400);
    const semPasta = await fetch(base + "/api/varrer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(semPasta.status, 400);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test("rota desconhecida é 404 e método errado é 405", async () => {
  assert.equal((await fetch(base + "/api/nao-existe")).status, 404);
  assert.equal((await fetch(base + "/api/relatorio", { method: "POST" })).status, 405);
  assert.equal((await fetch(base + "/api/analisar")).status, 405);
  assert.equal((await fetch(base + "/", { method: "DELETE" })).status, 405);
});
