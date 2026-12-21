import type {
  EventoAoVivoResumo,
  ModalidadeEvento,
  SessaoAoVivo,
} from "@mind/contrato";

export const rotuloModalidade: Readonly<Record<ModalidadeEvento, string>> = {
  online: "Online",
  presencial: "Presencial",
  hibrido: "Híbrido",
};

const MINUTO_MS = 60_000;

export const fimDoEvento = (evento: EventoAoVivoResumo) =>
  new Date(Date.parse(evento.inicio) + evento.duracaoMinutos * MINUTO_MS);

export const situacaoDoEvento = (
  evento: EventoAoVivoResumo,
  agora: Date,
): "futuro" | "agora" | "encerrado" => {
  if (fimDoEvento(evento).getTime() <= agora.getTime()) return "encerrado";
  return Date.parse(evento.inicio) <= agora.getTime() ? "agora" : "futuro";
};

export const sessaoAcontecendo = (sessao: SessaoAoVivo, agora: Date) =>
  Date.parse(sessao.inicio) <= agora.getTime() &&
  agora.getTime() < Date.parse(sessao.fim);

/** Data e hora no formato do iCalendar, em UTC. */
const dataIcs = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

const escaparIcs = (texto: string) =>
  texto
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");

/**
 * O convite do encontro para a agenda do aparelho: um evento por sessão,
 * com sala ou modalidade no local. Não sai do aparelho.
 */
export const convitePorSessao = (
  evento: EventoAoVivoResumo,
  sessoes: readonly SessaoAoVivo[],
): string => {
  const agora = dataIcs(new Date().toISOString());
  const eventos = sessoes.flatMap((sessao) => [
    "BEGIN:VEVENT",
    `UID:${sessao.id}@trilhas`,
    `DTSTAMP:${agora}`,
    `DTSTART:${dataIcs(sessao.inicio)}`,
    `DTEND:${dataIcs(sessao.fim)}`,
    `SUMMARY:${escaparIcs(`${evento.titulo} · ${sessao.titulo}`)}`,
    `LOCATION:${escaparIcs(
      sessao.sala === null
        ? `${rotuloModalidade[sessao.modalidade]} · ${evento.local}`
        : `${sessao.sala} · ${evento.local}`,
    )}`,
    "END:VEVENT",
  ]);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Trilhas//Encontros//PT-BR",
    ...eventos,
    "END:VCALENDAR",
  ].join("\r\n");
};

export const baixarConvite = (nome: string, conteudo: string) => {
  const url = URL.createObjectURL(
    new Blob([conteudo], { type: "text/calendar;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${nome}.ics`;
  link.click();
  URL.revokeObjectURL(url);
};
