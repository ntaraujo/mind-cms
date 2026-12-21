import type { SearchSchemaInput } from "@tanstack/react-router";

import { jornadaIdSchema, type JornadaId } from "@mind/contrato";

/** Os recortes de tempo que o painel oferece, contados a partir de agora. */
export const periodosDoPainel = ["30d", "90d", "12m"] as const;
export type PeriodoPainel = (typeof periodosDoPainel)[number];

export const rotuloDoPeriodo: Record<PeriodoPainel, string> = {
  "30d": "30 dias",
  "90d": "90 dias",
  "12m": "12 meses",
};

/** O painel abre nos últimos 90 dias e em todas as jornadas do pacote. */
export const recortePadrao = {
  periodo: "90d",
  jornada: "todas",
} as const satisfies { periodo: PeriodoPainel; jornada: "todas" };

export type JornadaDoRecorte = JornadaId | "todas";

export interface RecortePainel {
  readonly periodo: PeriodoPainel;
  readonly jornada: JornadaDoRecorte;
}

const ehPeriodo = (valor: unknown): valor is PeriodoPainel =>
  periodosDoPainel.some((periodo) => periodo === valor);

/**
 * O recorte lido do endereço, ou por que ele não vale. Um valor que não
 * existe é falha, mostrada na tela, não um padrão.
 */
export type LeituraRecorte =
  | ({ readonly valido: true } & RecortePainel)
  | { readonly valido: false; readonly motivo: string };

/**
 * Lê o recorte do endereço. Quem navega passa um `RecortePainel`; o endereço
 * pode ter sido digitado, então cada valor é lido aqui, na borda, como
 * desconhecido.
 */
export const lerRecorte = (
  search: RecortePainel & SearchSchemaInput,
): LeituraRecorte => {
  const periodo: unknown = search.periodo;
  if (!ehPeriodo(periodo)) {
    return {
      valido: false,
      motivo: `Período do painel desconhecido: ${JSON.stringify(periodo)}`,
    };
  }
  const jornada: unknown = search.jornada;
  if (jornada === "todas") return { valido: true, periodo, jornada };
  const jornadaId = jornadaIdSchema.safeParse(jornada);
  if (!jornadaId.success) {
    return {
      valido: false,
      motivo: `Jornada do painel inválida: ${JSON.stringify(jornada)}`,
    };
  }
  return { valido: true, periodo, jornada: jornadaId.data };
};

export const intervaloDoPeriodo = (
  periodo: PeriodoPainel,
  agora: Date,
): { readonly inicio: string; readonly fim: string } => {
  const inicio = new Date(agora);
  switch (periodo) {
    case "30d":
      inicio.setDate(inicio.getDate() - 30);
      break;
    case "90d":
      inicio.setDate(inicio.getDate() - 90);
      break;
    case "12m":
      inicio.setFullYear(inicio.getFullYear() - 1);
      break;
  }
  inicio.setHours(0, 0, 0, 0);
  return { inicio: inicio.toISOString(), fim: agora.toISOString() };
};
