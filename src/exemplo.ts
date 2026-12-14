// exemplo.ts — escala de exemplo determinística do ARA 455 Turno.
//
// Uma semana (segunda 2026-01-05 08:00 UTC a segunda 2026-01-12
// 08:00 UTC), turnos de 12h (dia 08h–20h, noite 20h–08h), cinco
// pessoas — e os problemas plantados de propósito para a
// demonstração ter o que apontar:
//
//   · lacuna: a noite de quinta (08→09) ninguém cobre — 12h;
//   · sobrecarga: Ana faz 54h na semana, 44,4% delas à noite;
//   · descanso zero: Ana sai do plantão de sábado à noite às 08h
//     de domingo e já entra no reforço das 08h;
//   · sobreposições: sábado de dia (Bruno + Elisa, 12h) e domingo
//     de manhã (Carla + Ana, 6h).
//
// Os mesmos 15 turnos vivem repartidos em exemplo/ nos três
// formatos (escala.json, plantao-reforco.csv, plantao.ics), e um
// teste garante que `scan exemplo` reproduz esta demonstração.

import type { Coleta } from "./escala.ts";
import { coletarDeLista } from "./escala.ts";

export const TURNOS_EXEMPLO = [
  { pessoa: "Bruno", inicio: "2026-01-05T08:00:00Z", fim: "2026-01-05T20:00:00Z", equipe: "plataforma" },
  { pessoa: "Ana", inicio: "2026-01-05T20:00:00Z", fim: "2026-01-06T08:00:00Z", equipe: "plataforma" },
  { pessoa: "Carla", inicio: "2026-01-06T08:00:00Z", fim: "2026-01-06T20:00:00Z", equipe: "plataforma" },
  { pessoa: "Ana", inicio: "2026-01-06T20:00:00Z", fim: "2026-01-07T08:00:00Z", equipe: "plataforma" },
  { pessoa: "Diego", inicio: "2026-01-07T08:00:00Z", fim: "2026-01-07T20:00:00Z", equipe: "plataforma" },
  { pessoa: "Bruno", inicio: "2026-01-07T20:00:00Z", fim: "2026-01-08T08:00:00Z", equipe: "plataforma" },
  { pessoa: "Elisa", inicio: "2026-01-08T08:00:00Z", fim: "2026-01-08T20:00:00Z", equipe: "plataforma" },
  // noite de quinta descoberta: 2026-01-08T20:00 → 2026-01-09T08:00
  { pessoa: "Ana", inicio: "2026-01-09T08:00:00Z", fim: "2026-01-09T20:00:00Z", equipe: "plataforma" },
  { pessoa: "Carla", inicio: "2026-01-09T20:00:00Z", fim: "2026-01-10T08:00:00Z", equipe: "plataforma" },
  { pessoa: "Bruno", inicio: "2026-01-10T08:00:00Z", fim: "2026-01-10T20:00:00Z", equipe: "plataforma" },
  { pessoa: "Elisa", inicio: "2026-01-10T08:00:00Z", fim: "2026-01-10T20:00:00Z", equipe: "plataforma" },
  { pessoa: "Ana", inicio: "2026-01-10T20:00:00Z", fim: "2026-01-11T08:00:00Z", equipe: "plataforma" },
  { pessoa: "Carla", inicio: "2026-01-11T08:00:00Z", fim: "2026-01-11T20:00:00Z", equipe: "plataforma" },
  { pessoa: "Ana", inicio: "2026-01-11T08:00:00Z", fim: "2026-01-11T14:00:00Z", equipe: "plataforma" },
  { pessoa: "Diego", inicio: "2026-01-11T20:00:00Z", fim: "2026-01-12T08:00:00Z", equipe: "plataforma" },
];

export function coletaDoExemplo(): Coleta {
  const coleta = coletarDeLista(TURNOS_EXEMPLO, "exemplo");
  return coleta;
}
