import type {
  AlvoConfiguracao,
  CamadaConfiguracao,
  EscopoChaveApi,
  MembroDaEmpresa,
  PassoConfiguracao,
  Pilar,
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
  turma: "Uma turma",
  trilha: "Uma trilha",
  aluno: "Só esta pessoa",
};

export const rotuloDoEscopo: Record<EscopoChaveApi, string> = {
  "configuracao:ler": "Ler atribuições e prioridades",
  "configuracao:alterar": "Gravar atribuições e prioridades",
  "eventos:presenca": "Registrar presença em vídeo",
  "integracoes:ler": "Ver destinos de webhook e entregas",
  "integracoes:gerenciar": "Alterar e remover destinos de webhook",
  "integracoes:sinais": "Enviar sinais para as recomendações",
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

/**
 * Um texto do painel que cita uma pessoa pelo id. A pessoa pode ter saído
 * da empresa depois de gravar ou de receber a atribuição: aí o texto é a
 * falha, explícita, para a tela mostrar no lugar do nome.
 */
export type TextoComPessoa =
  | { readonly ok: true; readonly texto: string }
  | { readonly ok: false; readonly falha: string };

/** Quem definiu um passo da cadeia, pelo nome que a pessoa tem na empresa. */
export const autoriaDoPasso = (
  passo: PassoConfiguracao,
  membros: NomesDeMembros,
): TextoComPessoa => {
  const { origem } = passo;
  switch (origem.tipo) {
    case "codigo":
      return {
        ok: true,
        texto:
          passo.alvo.camada === "padrao"
            ? "Padrão do produto"
            : "Registrada na implantação",
      };
    case "chaveApi":
      return { ok: true, texto: "Por uma integração da empresa" };
    case "usuario": {
      const membro = membros.get(origem.usuarioId);
      return membro === undefined
        ? {
            ok: false,
            falha:
              "Quem gravou esta atribuição não está entre os membros da empresa",
          }
        : { ok: true, texto: `Por ${membro.nome}` };
    }
  }
};

/** Para quem uma sobrescrita vale, em palavras. */
export const paraQuemVale = (
  alvo: AlvoConfiguracao,
  membros: NomesDeMembros,
): TextoComPessoa => {
  switch (alvo.camada) {
    case "global":
      return { ok: true, texto: "Todas as empresas" };
    case "empresa":
      return { ok: true, texto: "Toda a empresa" };
    case "turma":
      return { ok: true, texto: "Uma turma da empresa" };
    case "trilha":
      return { ok: true, texto: "Quem está numa trilha" };
    case "aluno": {
      const membro = membros.get(alvo.alunoId);
      return membro === undefined
        ? {
            ok: false,
            falha: "A pessoa desta atribuição não está entre os membros",
          }
        : { ok: true, texto: membro.nome };
    }
  }
};

/** O texto de um `TextoComPessoa`: o nome ou, no lugar dele, a falha. */
export const textoOuFalha = (texto: TextoComPessoa): string =>
  texto.ok ? texto.texto : texto.falha;

/**
 * Um dia do calendário (AAAA-MM-DD, como o campo de data entrega) vale até
 * o fim dele, no fuso de quem escolhe: data e hora sem fuso são lidas como
 * hora local.
 */
export const fimDoDia = (data: string): string =>
  new Date(`${data}T23:59:59`).toISOString();

/** Texto livre opcional: em branco quer dizer que o aluno não vê motivo. */
export const textoOuNulo = (texto: string): string | null => {
  const limpo = texto.trim();
  return limpo.length === 0 ? null : limpo;
};
