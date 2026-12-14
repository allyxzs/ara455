// grafico.test.ts — assets/grafico.svg reproduzível byte a byte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gerarGrafico } from "../src/grafico.ts";

test("grafico gerado é idêntico ao assets/grafico.svg versionado", () => {
  const caminho = new URL("../assets/grafico.svg", import.meta.url).pathname;
  assert.equal(gerarGrafico(), readFileSync(caminho, "utf-8"));
});

test("grafico traz os números do exemplo", () => {
  const svg = gerarGrafico();
  assert.match(svg, /ARA 455 · Turno/);
  assert.match(svg, /Ana/);
  assert.match(svg, /54h \(24h à noite\)/);
  assert.match(svg, /média 34,8h/);
  assert.match(svg, /cobertura de 92,86%/);
  assert.match(svg, /próximo sugerido: Elisa/);
});
