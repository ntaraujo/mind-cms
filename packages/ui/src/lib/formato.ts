const DIA_MS = 24 * 60 * 60 * 1000;

export const formatarDuracao = (minutos: number): string => {
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto === 0
    ? `${horas} h`
    : `${horas} h ${String(resto).padStart(2, "0")} min`;
};

const dataCurta = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
});
const dataLonga = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const diaEHora = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

/** Datas sem hora ("2026-12-31") são do dia local, não meia-noite em UTC. */
const dataLocal = (isoData: string): Date => {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoData);
  if (partes === null)
    throw new Error(`Data sem o formato AAAA-MM-DD: ${isoData}`);
  return new Date(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
};

export const formatarDataCurta = (iso: string) =>
  dataCurta
    .format(iso.length === 10 ? dataLocal(iso) : new Date(iso))
    .replace(".", "");

export const formatarDataLonga = (iso: string) =>
  dataLonga.format(iso.length === 10 ? dataLocal(iso) : new Date(iso));

export const formatarDiaEHora = (iso: string) => diaEHora.format(new Date(iso));

/** Se o instante cai no dia de hoje, no fuso de quem vê. */
export const ehHoje = (iso: string): boolean =>
  new Date(iso).toDateString() === new Date().toDateString();

export const diasAte = (isoData: string): number => {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  return Math.round((dataLocal(isoData).getTime() - hoje.getTime()) / DIA_MS);
};

export const formatarPrazo = (isoData: string): string => {
  const dias = diasAte(isoData);
  if (dias < 0) return `venceu em ${formatarDataCurta(isoData)}`;
  if (dias === 0) return "vence hoje";
  if (dias === 1) return "vence amanhã";
  return `até ${formatarDataCurta(isoData)} · faltam ${dias} dias`;
};

export const porcentagem = (fracao: number) => `${Math.round(fracao * 100)}%`;

export const plural = (
  quantidade: number,
  singular: string,
  pluralForma: string,
) => `${quantidade} ${quantidade === 1 ? singular : pluralForma}`;

/** Horas em forma curta para números grandes: "45 min", "1,8 h", "12 h". */
export const formatarHoras = (minutos: number): string => {
  if (minutos < 60) return `${minutos} min`;
  const horas = minutos / 60;
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: horas < 10 ? 1 : 0 }).format(horas)} h`;
};

const hora = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
});
export const formatarHora = (iso: string) => hora.format(new Date(iso));
