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

/** Lê o recorte do endereço. Um valor que não existe é erro, não um padrão. */
export const lerRecorte = (search: Record<string, unknown>): RecortePainel => {
  const periodo = search["periodo"];
  if (!ehPeriodo(periodo)) {
    throw new Error(
      `Período do painel desconhecido: ${JSON.stringify(periodo)}`,
    );
  }
  const jornada = search["jornada"];
  return {
    periodo,
    jornada: jornada === "todas" ? "todas" : jornadaIdSchema.parse(jornada),
  };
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
