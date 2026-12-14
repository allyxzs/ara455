// varredura.ts — coleta os arquivos de escala de uma pasta local.
//
// Só lê arquivos cujo nome anuncia escala (escala, turno, plantao,
// oncall/on-call, roster, schedule) com extensão .json, .csv ou
// .ics — o resto da pasta não é tocado. Recursivo, sem seguir links
// simbólicos, pulando pastas de dependência/build, com teto de
// arquivos e de tamanho por arquivo. Nada sai da máquina.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { ArquivoBruto } from "./escala.ts";

const PASTAS_PULADAS = new Set([
  "node_modules", ".git", "dist", "build", "coverage",
  ".next", ".turbo", ".cache", "vendor", "__pycache__",
]);
const NOME_ESCALA = /(escala|turno|plantao|plantão|on-?call|roster|schedule)/i;
const EXTENSOES = [".json", ".csv", ".ics"];
const MAX_ARQUIVOS = 500;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_PROFUNDIDADE = 8;

export function coletarArquivos(pasta: string): ArquivoBruto[] {
  let raiz;
  try {
    raiz = statSync(pasta);
  } catch {
    throw new Error(`pasta não encontrada: ${pasta}`);
  }
  if (!raiz.isDirectory()) {
    // Aceita também um arquivo de escala direto.
    if (EXTENSOES.some((e) => pasta.toLowerCase().endsWith(e))) {
      return [{ caminho: pasta, conteudo: readFileSync(pasta, "utf-8") }];
    }
    throw new Error(`não é uma pasta nem arquivo de escala (.json/.csv/.ics): ${pasta}`);
  }
  const arquivos: ArquivoBruto[] = [];
  const andar = (atual: string, profundidade: number): void => {
    if (profundidade > MAX_PROFUNDIDADE || arquivos.length >= MAX_ARQUIVOS) return;
    let entradas;
    try {
      entradas = readdirSync(atual, { withFileTypes: true });
    } catch {
      return; // pasta ilegível no meio do caminho: pula, não derruba
    }
    entradas.sort((a, b) => a.name.localeCompare(b.name));
    for (const entrada of entradas) {
      if (arquivos.length >= MAX_ARQUIVOS) return;
      const caminho = join(atual, entrada.name);
      if (entrada.isSymbolicLink()) continue;
      if (entrada.isDirectory()) {
        if (!PASTAS_PULADAS.has(entrada.name)) andar(caminho, profundidade + 1);
      } else if (entrada.isFile()) {
        const minusculo = entrada.name.toLowerCase();
        if (!EXTENSOES.some((e) => minusculo.endsWith(e))) continue;
        if (!NOME_ESCALA.test(entrada.name)) continue;
        try {
          if (statSync(caminho).size > MAX_BYTES) continue;
          arquivos.push({
            caminho: relative(pasta, caminho) || entrada.name,
            conteudo: readFileSync(caminho, "utf-8"),
          });
        } catch {
          // arquivo que some no meio da varredura: ignora
        }
      }
    }
  };
  andar(pasta, 0);
  return arquivos;
}
