// escala.ts — núcleo do ARA 455 Turno.
//
// Lê escalas de plantão (on-call) de arquivos locais — JSON, CSV e
// ICS — e aponta cobertura, lacunas, sobreposições, sobrecarga,
// descanso curto e o rodízio justo (quem deveria ser o próximo).
// Tudo determinístico e local: nenhum nome sai da máquina.
//
// Convenção de tempo: instantes com fuso (Z ou ±hh:mm) são
// respeitados; horários "ingênuos" (sem fuso) são lidos como UTC,
// para a análise ser a mesma em qualquer máquina. Noite = 22h–06h,
// fim de semana = sábado e domingo, semana = segunda a domingo,
// tudo no relógio UTC assim definido.

export interface Turno {
  pessoa: string;
  inicio: string; // ISO 8601 UTC
  fim: string; // ISO 8601 UTC
  equipe: string;
  origem: string; // arquivo ou "colado"/"exemplo"
}

export interface ArquivoBruto {
  caminho: string;
  conteudo: string;
}

export interface Segmento {
  inicio: string;
  fim: string;
  horas: number;
  pessoas: string[];
}

export interface PessoaRelatorio {
  nome: string;
  equipes: string[];
  turnos: number;
  horas: number;
  horasNoite: number;
  horasFimDeSemana: number;
  participacao: number; // 0–100, % das horas-pessoa
  maiorSemanaHoras: number;
  maiorSemanaInicio: string | null;
  sequenciaDias: number; // maior sequência de dias corridos com turno
  menorDescansoHoras: number | null;
  ultimoFim: string;
  descansoDesdeUltimoHoras: number; // até o fim do período analisado
  pontosRodizio: number; // horas + ½ noite + ½ fim de semana
}

export interface Aviso {
  tipo:
    | "lacuna"
    | "sobrecarga-semanal"
    | "noite-demais"
    | "descanso-curto"
    | "sobreposicao-propria"
    | "desigualdade"
    | "entrada-invalida";
  mensagem: string;
  pessoa: string | null;
}

export interface Relatorio {
  resumo: {
    pessoas: number;
    turnos: number;
    equipes: number;
    horasPessoa: number;
    percentualCoberto: number;
    lacunas: number;
    horasDescobertas: number;
    avisos: number;
  };
  periodo: { inicio: string; fim: string; horas: number };
  cobertura: {
    horasCobertas: number;
    horasDescobertas: number;
    percentual: number;
    horasSobrepostas: number; // com 2+ pessoas ao mesmo tempo
    picoSimultaneo: number;
  };
  lacunas: Segmento[];
  sobreposicoes: Segmento[];
  pessoas: PessoaRelatorio[];
  equipes: { nome: string; pessoas: string[]; horas: number }[];
  rodizio: {
    mediaHoras: number;
    medianaHoras: number;
    gini: number; // 0 = perfeitamente igual, 1 = uma pessoa faz tudo
    razaoMaxMin: number | null;
    proximoSugerido: string | null;
    motivo: string;
    ranking: string[]; // do menor para o maior pontosRodizio
  };
  avisos: Aviso[];
  turnos: Turno[];
}

// Limiares dos avisos (documentados no README; são heurísticas de
// conversa, não regra trabalhista).
export const LIMIARES = {
  horasSemana: 48,
  fracaoNoite: 0.4,
  descansoMinimoHoras: 12,
  razaoMaxMin: 2,
};

const HORA = 3600_000;
const DIA = 24 * HORA;

function arredondar(valor: number, casas = 3): number {
  const fator = 10 ** casas;
  return Math.round(valor * fator) / fator;
}

// Número para mensagem ao leitor, com vírgula decimal.
function num(valor: number): string {
  return String(valor).replace(".", ",");
}

export function paraInstante(texto: unknown): number | null {
  if (typeof texto !== "string") return null;
  const limpo = texto.trim();
  if (limpo === "") return null;
  // ICS básico: 20260105T080000Z ou 20260105T080000
  const ics = limpo.match(
    /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/,
  );
  if (ics) {
    const [, a, m, d, hh = "00", mm = "00", ss = "00"] = ics;
    return Date.UTC(+a, +m - 1, +d, +hh, +mm, +ss);
  }
  let iso = limpo.replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso += "T00:00:00Z";
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(iso)) iso += "Z";
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function iso(ms: number): string {
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

const ALIASES: Record<string, string[]> = {
  pessoa: ["pessoa", "nome", "quem", "plantonista", "responsavel", "name", "person", "assignee"],
  inicio: ["inicio", "comeco", "start", "de", "entrada", "begin"],
  fim: ["fim", "termino", "end", "ate", "saida", "finish"],
  equipe: ["equipe", "time", "team", "grupo", "servico", "service"],
};

function campo(registro: Record<string, unknown>, chave: string): unknown {
  for (const alias of ALIASES[chave]) {
    if (registro[alias] !== undefined) return registro[alias];
  }
  // aceita acento/caixa diferentes: "Início", "Responsável"…
  const normalizar = (t: string) =>
    t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  for (const [k, v] of Object.entries(registro)) {
    if (ALIASES[chave].includes(normalizar(k))) return v;
  }
  return undefined;
}

export interface Coleta {
  turnos: Turno[];
  avisos: Aviso[];
}

function adicionar(
  coleta: Coleta,
  pessoa: unknown,
  inicioTexto: unknown,
  fimTexto: unknown,
  equipe: unknown,
  origem: string,
): void {
  const nome = typeof pessoa === "string" ? pessoa.trim() : "";
  const inicio = paraInstante(inicioTexto);
  const fim = paraInstante(fimTexto);
  if (nome === "" || inicio === null || fim === null || fim <= inicio) {
    coleta.avisos.push({
      tipo: "entrada-invalida",
      pessoa: nome === "" ? null : nome,
      mensagem:
        `Entrada ignorada em ${origem}: ` +
        `pessoa=${JSON.stringify(pessoa)} inicio=${JSON.stringify(inicioTexto)} ` +
        `fim=${JSON.stringify(fimTexto)} (exige nome e fim depois do início).`,
    });
    return;
  }
  coleta.turnos.push({
    pessoa: nome,
    inicio: iso(inicio),
    fim: iso(fim),
    equipe: typeof equipe === "string" && equipe.trim() !== "" ? equipe.trim() : "geral",
    origem,
  });
}

function coletarJson(coleta: Coleta, conteudo: string, origem: string): void {
  let dados: unknown;
  try {
    dados = JSON.parse(conteudo);
  } catch {
    coleta.avisos.push({
      tipo: "entrada-invalida",
      pessoa: null,
      mensagem: `JSON ilegível ignorado: ${origem}.`,
    });
    return;
  }
  const deLista = (lista: unknown[], equipePadrao?: unknown) => {
    for (const item of lista) {
      if (typeof item !== "object" || item === null) continue;
      const r = item as Record<string, unknown>;
      adicionar(
        coleta,
        campo(r, "pessoa"),
        campo(r, "inicio"),
        campo(r, "fim"),
        campo(r, "equipe") ?? equipePadrao,
        origem,
      );
    }
  };
  if (Array.isArray(dados)) return deLista(dados);
  if (typeof dados !== "object" || dados === null) return;
  const raiz = dados as Record<string, unknown>;
  for (const chave of ["turnos", "escala", "plantao", "plantões", "shifts", "oncall"]) {
    if (Array.isArray(raiz[chave])) deLista(raiz[chave] as unknown[]);
  }
  if (Array.isArray(raiz.pessoas)) {
    for (const item of raiz.pessoas as unknown[]) {
      if (typeof item !== "object" || item === null) continue;
      const p = item as Record<string, unknown>;
      const nome = campo(p, "pessoa");
      if (Array.isArray(p.turnos)) {
        for (const t of p.turnos as unknown[]) {
          if (typeof t !== "object" || t === null) continue;
          const r = t as Record<string, unknown>;
          adicionar(coleta, nome, campo(r, "inicio"), campo(r, "fim"),
            campo(r, "equipe") ?? campo(p, "equipe"), origem);
        }
      }
    }
  }
}

// CSV simples com aspas; delimitador , ou ; detectado no cabeçalho.
export function linhasCsv(conteudo: string): string[][] {
  const primeira = conteudo.split(/\r?\n/, 1)[0] ?? "";
  const delimitador = primeira.split(";").length > primeira.split(",").length ? ";" : ",";
  const linhas: string[][] = [];
  let celula = "";
  let linha: string[] = [];
  let aspas = false;
  for (let i = 0; i < conteudo.length; i++) {
    const c = conteudo[i];
    if (aspas) {
      if (c === '"' && conteudo[i + 1] === '"') { celula += '"'; i++; }
      else if (c === '"') aspas = false;
      else celula += c;
    } else if (c === '"') aspas = true;
    else if (c === delimitador) { linha.push(celula); celula = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && conteudo[i + 1] === "\n") i++;
      linha.push(celula); celula = "";
      if (linha.some((v) => v.trim() !== "")) linhas.push(linha);
      linha = [];
    } else celula += c;
  }
  linha.push(celula);
  if (linha.some((v) => v.trim() !== "")) linhas.push(linha);
  return linhas;
}

function coletarCsv(coleta: Coleta, conteudo: string, origem: string): void {
  const linhas = linhasCsv(conteudo);
  if (linhas.length < 2) return;
  const cabecalho = linhas[0].map((h) => h.trim());
  for (const valores of linhas.slice(1)) {
    const registro: Record<string, unknown> = {};
    cabecalho.forEach((h, i) => { registro[h] = (valores[i] ?? "").trim(); });
    adicionar(coleta, campo(registro, "pessoa"), campo(registro, "inicio"),
      campo(registro, "fim"), campo(registro, "equipe"), origem);
  }
}

function coletarIcs(coleta: Coleta, conteudo: string, origem: string): void {
  // Desdobra linhas continuadas (RFC 5545: espaço/tab no início).
  const texto = conteudo.replace(/\r?\n[ \t]/g, "");
  for (const bloco of texto.split(/BEGIN:VEVENT/i).slice(1)) {
    const corpo = bloco.split(/END:VEVENT/i)[0];
    const pegar = (nome: string): string | null => {
      const m = corpo.match(new RegExp(`^${nome}(?:;[^:\\r\\n]*)?:(.*)$`, "im"));
      return m ? m[1].trim() : null;
    };
    let pessoa: string | null = null;
    const attendee = corpo.match(/^ATTENDEE;[^:\r\n]*CN=([^;:\r\n]+)/im);
    if (attendee) pessoa = attendee[1].trim();
    if (!pessoa) {
      const sumario = pegar("SUMMARY") ?? "";
      // "Plantão: Ana", "On-call — Ana", ou só "Ana".
      pessoa = sumario
        .replace(/^(plant[aã]o|on-?call|turno|escala)\s*[:\-—]\s*/i, "")
        .trim() || null;
    }
    const inicio = pegar("DTSTART");
    let fim = pegar("DTEND");
    if (!fim && inicio) {
      const dur = pegar("DURATION")?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/i);
      const base = paraInstante(inicio);
      if (dur && base !== null) {
        fim = iso(base + (+(dur[1] ?? 0)) * HORA + (+(dur[2] ?? 0)) * 60_000);
      } else if (base !== null) {
        fim = iso(base + HORA); // sem DTEND/DURATION: assume 1h
      }
    }
    adicionar(coleta, pessoa, inicio, fim, pegar("CATEGORIES"), origem);
  }
}

export function coletarDeArquivos(arquivos: ArquivoBruto[]): Coleta {
  const coleta: Coleta = { turnos: [], avisos: [] };
  for (const arquivo of arquivos) {
    const minusculo = arquivo.caminho.toLowerCase();
    if (minusculo.endsWith(".json")) coletarJson(coleta, arquivo.conteudo, arquivo.caminho);
    else if (minusculo.endsWith(".csv")) coletarCsv(coleta, arquivo.conteudo, arquivo.caminho);
    else if (minusculo.endsWith(".ics")) coletarIcs(coleta, arquivo.conteudo, arquivo.caminho);
    else {
      coleta.avisos.push({
        tipo: "entrada-invalida",
        pessoa: null,
        mensagem: `Arquivo ignorado (extensão não suportada): ${arquivo.caminho}.`,
      });
    }
  }
  return coleta;
}

export function coletarDeLista(lista: unknown, origem = "colado"): Coleta {
  const coleta: Coleta = { turnos: [], avisos: [] };
  coletarJson(coleta, JSON.stringify(lista), origem);
  return coleta;
}

// Horas do intervalo que caem na janela pedida, fatiando por hora
// cheia (exato para turnos com minutos quebrados).
function horasNaJanela(
  inicio: number,
  fim: number,
  dentro: (instante: number) => boolean,
): number {
  let total = 0;
  let cursor = inicio;
  while (cursor < fim) {
    const proximaHora = Math.floor(cursor / HORA) * HORA + HORA;
    const trechoFim = Math.min(fim, proximaHora);
    if (dentro(cursor)) total += (trechoFim - cursor) / HORA;
    cursor = trechoFim;
  }
  return total;
}

const ehNoite = (ms: number) => {
  const h = new Date(ms).getUTCHours();
  return h >= 22 || h < 6;
};
const ehFimDeSemana = (ms: number) => {
  const d = new Date(ms).getUTCDay();
  return d === 0 || d === 6;
};

function segundaDaSemana(ms: number): number {
  const data = new Date(ms);
  const meiaNoite = Date.UTC(data.getUTCFullYear(), data.getUTCMonth(), data.getUTCDate());
  const diaSemana = (data.getUTCDay() + 6) % 7; // segunda = 0
  return meiaNoite - diaSemana * DIA;
}

function gini(valores: number[]): number {
  const n = valores.length;
  const soma = valores.reduce((a, b) => a + b, 0);
  if (n === 0 || soma === 0) return 0;
  const ordenados = [...valores].sort((a, b) => a - b);
  let acumulado = 0;
  ordenados.forEach((v, i) => { acumulado += (i + 1) * v; });
  return arredondar((2 * acumulado) / (n * soma) - (n + 1) / n, 4);
}

export function analisar(coleta: Coleta): Relatorio {
  if (coleta.turnos.length === 0) {
    throw new Error("nenhum turno válido encontrado na escala");
  }
  const turnos = [...coleta.turnos].sort(
    (a, b) => a.inicio.localeCompare(b.inicio) || a.pessoa.localeCompare(b.pessoa),
  );
  const inicioPeriodo = Math.min(...turnos.map((t) => Date.parse(t.inicio)));
  const fimPeriodo = Math.max(...turnos.map((t) => Date.parse(t.fim)));

  // Varredura da cobertura: eventos de entrada/saída.
  const eventos = new Map<number, { entram: string[]; saem: string[] }>();
  for (const t of turnos) {
    for (const [instante, chave] of [
      [Date.parse(t.inicio), "entram"],
      [Date.parse(t.fim), "saem"],
    ] as const) {
      const ev = eventos.get(instante) ?? { entram: [], saem: [] };
      ev[chave].push(t.pessoa);
      eventos.set(instante, ev);
    }
  }
  const instantes = [...eventos.keys()].sort((a, b) => a - b);
  const ativos = new Map<string, number>();
  const lacunas: Segmento[] = [];
  const sobreposicoes: Segmento[] = [];
  let horasCobertas = 0;
  let horasSobrepostas = 0;
  let pico = 0;
  const empurrar = (lista: Segmento[], seg: Segmento) => {
    const ultimo = lista[lista.length - 1];
    if (
      ultimo && ultimo.fim === seg.inicio &&
      ultimo.pessoas.join("\0") === seg.pessoas.join("\0")
    ) {
      ultimo.fim = seg.fim;
      ultimo.horas = arredondar(ultimo.horas + seg.horas);
    } else lista.push(seg);
  };
  for (let i = 0; i < instantes.length - 1; i++) {
    const agora = instantes[i];
    const ev = eventos.get(agora)!;
    for (const p of ev.saem) ativos.set(p, (ativos.get(p) ?? 1) - 1);
    for (const p of ev.entram) ativos.set(p, (ativos.get(p) ?? 0) + 1);
    const presentes = [...ativos.entries()].filter(([, n]) => n > 0).map(([p]) => p).sort();
    const totalAtivos = [...ativos.values()].reduce((a, b) => a + Math.max(b, 0), 0);
    pico = Math.max(pico, totalAtivos);
    const proximo = instantes[i + 1];
    const horas = (proximo - agora) / HORA;
    if (horas <= 0) continue;
    const seg: Segmento = { inicio: iso(agora), fim: iso(proximo), horas: arredondar(horas), pessoas: presentes };
    if (totalAtivos === 0) empurrar(lacunas, seg);
    else {
      horasCobertas += horas;
      if (totalAtivos >= 2) {
        horasSobrepostas += horas;
        empurrar(sobreposicoes, seg);
      }
    }
  }
  const horasPeriodo = (fimPeriodo - inicioPeriodo) / HORA;
  const horasDescobertas = horasPeriodo - horasCobertas;

  // Por pessoa.
  const porPessoa = new Map<string, Turno[]>();
  for (const t of turnos) {
    const lista = porPessoa.get(t.pessoa) ?? [];
    lista.push(t);
    porPessoa.set(t.pessoa, lista);
  }
  const horasPessoaTotal = turnos.reduce(
    (soma, t) => soma + (Date.parse(t.fim) - Date.parse(t.inicio)) / HORA, 0,
  );
  const avisos: Aviso[] = [...coleta.avisos];
  const pessoas: PessoaRelatorio[] = [];
  for (const [nome, lista] of porPessoa) {
    let horas = 0, noite = 0, fds = 0;
    const semanas = new Map<number, number>();
    const dias = new Set<number>();
    for (const t of lista) {
      const a = Date.parse(t.inicio), b = Date.parse(t.fim);
      horas += (b - a) / HORA;
      noite += horasNaJanela(a, b, ehNoite);
      fds += horasNaJanela(a, b, ehFimDeSemana);
      let cursor = a;
      while (cursor < b) {
        const semana = segundaDaSemana(cursor);
        const trechoFim = Math.min(b, semana + 7 * DIA);
        semanas.set(semana, (semanas.get(semana) ?? 0) + (trechoFim - cursor) / HORA);
        cursor = trechoFim;
      }
      for (let d = Math.floor(a / DIA) * DIA; d < b; d += DIA) dias.add(d);
    }
    const ordenados = [...lista].sort((x, y) => x.inicio.localeCompare(y.inicio));
    let menorDescanso: number | null = null;
    for (let i = 1; i < ordenados.length; i++) {
      const descanso =
        (Date.parse(ordenados[i].inicio) - Date.parse(ordenados[i - 1].fim)) / HORA;
      menorDescanso = menorDescanso === null ? descanso : Math.min(menorDescanso, descanso);
      if (descanso < 0) {
        avisos.push({
          tipo: "sobreposicao-propria", pessoa: nome,
          mensagem: `${nome} está em dois turnos ao mesmo tempo: ${ordenados[i - 1].inicio}–${ordenados[i - 1].fim} e ${ordenados[i].inicio}–${ordenados[i].fim}.`,
        });
      } else if (descanso < LIMIARES.descansoMinimoHoras) {
        avisos.push({
          tipo: "descanso-curto", pessoa: nome,
          mensagem: `${nome} teve só ${num(arredondar(descanso, 2))}h de descanso entre ${ordenados[i - 1].fim} e ${ordenados[i].inicio} (mínimo de referência: ${LIMIARES.descansoMinimoHoras}h).`,
        });
      }
    }
    const diasOrdenados = [...dias].sort((a, b) => a - b);
    let sequencia = diasOrdenados.length === 0 ? 0 : 1;
    let corrida = sequencia;
    for (let i = 1; i < diasOrdenados.length; i++) {
      corrida = diasOrdenados[i] - diasOrdenados[i - 1] === DIA ? corrida + 1 : 1;
      sequencia = Math.max(sequencia, corrida);
    }
    let maiorSemana = 0;
    let maiorSemanaInicio: number | null = null;
    for (const [semana, h] of semanas) {
      if (h > maiorSemana) { maiorSemana = h; maiorSemanaInicio = semana; }
    }
    const ultimoFim = Math.max(...lista.map((t) => Date.parse(t.fim)));
    pessoas.push({
      nome,
      equipes: [...new Set(lista.map((t) => t.equipe))].sort(),
      turnos: lista.length,
      horas: arredondar(horas),
      horasNoite: arredondar(noite),
      horasFimDeSemana: arredondar(fds),
      participacao: arredondar((horas / horasPessoaTotal) * 100, 2),
      maiorSemanaHoras: arredondar(maiorSemana),
      maiorSemanaInicio: maiorSemanaInicio === null ? null : iso(maiorSemanaInicio),
      sequenciaDias: sequencia,
      menorDescansoHoras: menorDescanso === null ? null : arredondar(menorDescanso, 2),
      ultimoFim: iso(ultimoFim),
      descansoDesdeUltimoHoras: arredondar((fimPeriodo - ultimoFim) / HORA, 2),
      pontosRodizio: arredondar(horas + noite / 2 + fds / 2, 2),
    });
    if (maiorSemana > LIMIARES.horasSemana) {
      avisos.push({
        tipo: "sobrecarga-semanal", pessoa: nome,
        mensagem: `${nome} somou ${num(arredondar(maiorSemana, 2))}h na semana de ${maiorSemanaInicio === null ? "?" : iso(maiorSemanaInicio).slice(0, 10)} (referência: ${LIMIARES.horasSemana}h).`,
      });
    }
    if (horas > 0 && noite / horas > LIMIARES.fracaoNoite) {
      avisos.push({
        tipo: "noite-demais", pessoa: nome,
        mensagem: `${nome} fez ${num(arredondar((noite / horas) * 100, 1))}% das horas à noite (22h–06h), acima dos ${LIMIARES.fracaoNoite * 100}% de referência.`,
      });
    }
  }
  pessoas.sort((a, b) => b.horas - a.horas || a.nome.localeCompare(b.nome));

  for (const lacuna of lacunas) {
    avisos.push({
      tipo: "lacuna", pessoa: null,
      mensagem: `Ninguém de plantão de ${lacuna.inicio} a ${lacuna.fim} (${lacuna.horas}h descobertas).`,
    });
  }

  const horasLista = pessoas.map((p) => p.horas);
  const media = horasPessoaTotal / pessoas.length;
  const ordenadas = [...horasLista].sort((a, b) => a - b);
  const mediana = ordenadas.length % 2 === 1
    ? ordenadas[(ordenadas.length - 1) / 2]
    : (ordenadas[ordenadas.length / 2 - 1] + ordenadas[ordenadas.length / 2]) / 2;
  const razao = ordenadas[0] > 0 ? arredondar(ordenadas[ordenadas.length - 1] / ordenadas[0], 2) : null;
  if (razao !== null && razao > LIMIARES.razaoMaxMin && pessoas.length > 1) {
    avisos.push({
      tipo: "desigualdade", pessoa: null,
      mensagem: `Rodízio desigual: quem mais fez (${pessoas[0].nome}, ${pessoas[0].horas}h) fez ${num(razao)}× quem menos fez (${pessoas[pessoas.length - 1].nome}, ${pessoas[pessoas.length - 1].horas}h).`,
    });
  }
  const rankingPessoas = [...pessoas].sort(
    (a, b) =>
      a.pontosRodizio - b.pontosRodizio ||
      b.descansoDesdeUltimoHoras - a.descansoDesdeUltimoHoras ||
      a.nome.localeCompare(b.nome),
  );
  const sugerido = rankingPessoas[0] ?? null;

  const porEquipe = new Map<string, { pessoas: Set<string>; horas: number }>();
  for (const t of turnos) {
    const eq = porEquipe.get(t.equipe) ?? { pessoas: new Set(), horas: 0 };
    eq.pessoas.add(t.pessoa);
    eq.horas += (Date.parse(t.fim) - Date.parse(t.inicio)) / HORA;
    porEquipe.set(t.equipe, eq);
  }

  const percentual = horasPeriodo > 0 ? arredondar((horasCobertas / horasPeriodo) * 100, 2) : 100;
  return {
    resumo: {
      pessoas: pessoas.length,
      turnos: turnos.length,
      equipes: porEquipe.size,
      horasPessoa: arredondar(horasPessoaTotal),
      percentualCoberto: percentual,
      lacunas: lacunas.length,
      horasDescobertas: arredondar(horasDescobertas),
      avisos: avisos.length,
    },
    periodo: { inicio: iso(inicioPeriodo), fim: iso(fimPeriodo), horas: arredondar(horasPeriodo) },
    cobertura: {
      horasCobertas: arredondar(horasCobertas),
      horasDescobertas: arredondar(horasDescobertas),
      percentual,
      horasSobrepostas: arredondar(horasSobrepostas),
      picoSimultaneo: pico,
    },
    lacunas,
    sobreposicoes,
    pessoas,
    equipes: [...porEquipe.entries()]
      .map(([nome, eq]) => ({ nome, pessoas: [...eq.pessoas].sort(), horas: arredondar(eq.horas) }))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
    rodizio: {
      mediaHoras: arredondar(media, 2),
      medianaHoras: arredondar(mediana, 2),
      gini: gini(horasLista),
      razaoMaxMin: razao,
      proximoSugerido: sugerido?.nome ?? null,
      motivo: sugerido
        ? `${sugerido.nome} tem o menor placar de rodízio (${sugerido.pontosRodizio} pontos = ${sugerido.horas}h + ½ noite + ½ fim de semana) e descansou ${sugerido.descansoDesdeUltimoHoras}h desde o último turno até o fim do período.`
        : "sem pessoas na escala",
      ranking: rankingPessoas.map((p) => p.nome),
    },
    avisos,
    turnos,
  };
}
