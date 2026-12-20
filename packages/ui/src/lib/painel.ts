import type {
  CamadaConfiguracao,
  EscopoChaveApi,
  MembroDaEmpresa,
  Pilar,
  Sobrescrita,
  TipoEventoSaida,
  UsuarioId,
} from "@mind/contrato";

/** O nome e o tema de cada pilar, como docs/design.md os apresenta. */
export const rotuloDoPilar: Record<Pilar, string> = {
  flow: "Flow · Você",
  focus: "Focus · Trabalho",
  mastery: "Mastery · Time",
};

/** Como a camada de uma decisão aparece para quem administra. */
export const rotuloDaCamada: Record<CamadaConfiguracao, string> = {
  padrao: "Padrão do produto",
  global: "Plataforma",
  empresa: "Toda a empresa",
  trilha: "Trilha",
  aluno: "Só esta pessoa",
};

export const rotuloDoEscopo: Record<EscopoChaveApi, string> = {
  "configuracao:ler": "Ler atribuições e prioridades",
  "configuracao:alterar": "Gravar atribuições e prioridades",
  "eventos:presenca": "Registrar presença em vídeo",
};

export const rotuloDoEventoSaida: Record<TipoEventoSaida, string> = {
  "aula.publicada": "Aula publicada",
  "matricula.criada": "Matrícula criada",
  "aula.iniciada": "Aula iniciada",
  "aula.concluida": "Aula concluída",
  "trilha.concluida": "Trilha concluída",
  "reflexao.enviada": "Reflexão enviada (sem o texto)",
  "presenca.registrada": "Presença registrada",
  "checkin.respondido": "Check-in respondido",
};

export type NomesDeMembros = ReadonlyMap<UsuarioId, MembroDaEmpresa>;

export const indexarMembros = (
  membros: readonly MembroDaEmpresa[],
): NomesDeMembros =>
  new Map(membros.map((membro) => [membro.usuarioId, membro]));

/** Quem gravou a sobrescrita, pelo nome que a pessoa tem na empresa. */
export const autoriaDaSobrescrita = (
  sobrescrita: Sobrescrita,
  membros: NomesDeMembros,
): string => {
  const { origem } = sobrescrita;
  if (origem.tipo === "codigo") return "Registrada na implantação";
  const membro = membros.get(origem.usuarioId);
  if (membro === undefined) {
    throw new Error(
      `Quem gravou a sobrescrita ${sobrescrita.id} não está entre os membros da empresa`,
    );
  }
  return `Por ${membro.nome}`;
};

/** Um dia do calendário (AAAA-MM-DD) vale até o fim dele, no fuso de quem escolhe. */
export const fimDoDia = (data: string): string => {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (partes === null)
    throw new Error(`Data sem o formato AAAA-MM-DD: ${data}`);
  return new Date(
    Number(partes[1]),
    Number(partes[2]) - 1,
    Number(partes[3]),
    23,
    59,
    59,
  ).toISOString();
};

/** Hoje, no formato que o campo de data usa. */
export const hojeNoCampoDeData = (): string => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
};

/** Texto livre opcional: em branco quer dizer que o aluno não vê motivo. */
export const textoOuNulo = (texto: string): string | null => {
  const limpo = texto.trim();
  return limpo.length === 0 ? null : limpo;
};
