import {
  configuracaoContrato,
  configuracaoEscoposApi,
  empresaIdSchema,
  padroesConfiguracao,
  usuarioIdSchema,
  type AlvoConfiguracao,
  type ConfiguracaoResolvida,
  type CredencialGestao,
  type EmpresaId,
  type IdentificadorSobrescrita,
  type LerBemEstarLigado,
  type LerConfiguracao,
  type OrigemSobrescrita,
  type PassoConfiguracao,
  type SobrescritaConfiguracao,
} from "@mind/contrato";

import type { criarDefinidores } from "./contexto";
import type { SaidaEventos } from "./saida";

const indexar = ({ chave, alvo }: IdentificadorSobrescrita) => {
  switch (alvo.camada) {
    case "global":
      return JSON.stringify([chave, alvo.camada]);
    case "empresa":
      return JSON.stringify([chave, alvo.camada, alvo.empresaId]);
    case "turma":
      return JSON.stringify([chave, alvo.camada, alvo.empresaId, alvo.turmaId]);
    case "trilha":
      return JSON.stringify([
        chave,
        alvo.camada,
        alvo.empresaId,
        alvo.trilhaId,
      ]);
    case "aluno":
      return JSON.stringify([chave, alvo.camada, alvo.empresaId, alvo.alunoId]);
  }
};

const autorizar = (
  credencial: CredencialGestao,
  escopo: keyof typeof configuracaoEscoposApi,
  empresaId: EmpresaId | null,
): OrigemSobrescrita | null => {
  if (credencial.tipo === "chave-api") {
    const { contexto } = credencial;
    return empresaId === contexto.empresaId &&
      contexto.escopos.includes(configuracaoEscoposApi[escopo])
      ? { tipo: "chaveApi", chaveApiId: contexto.chaveApiId }
      : null;
  }
  const { contexto } = credencial;
  return contexto.papeis.includes("plataforma") ||
    (contexto.papeis.includes("admin") && empresaId === contexto.empresaId)
    ? { tipo: "usuario", usuarioId: contexto.usuarioId }
    : null;
};

export const sobrescritasConfiguracaoDemo = [
  "empresa-lumen",
  "empresa-ponte",
].map((id): SobrescritaConfiguracao => ({
  dado: { chave: "bemEstarLigado", valor: true },
  alvo: { camada: "empresa", empresaId: empresaIdSchema.parse(id) },
  origem: {
    tipo: "usuario",
    usuarioId: usuarioIdSchema.parse("usuario-equipe-plataforma"),
  },
  expiraEm: null,
  textoVisivel: null,
}));

export const criarMockConfiguracao = (
  { comSessaoOuChaveApi }: ReturnType<typeof criarDefinidores>,
  saida: Pick<SaidaEventos, "registrar" | "registrarConfiguracaoGlobal">,
  iniciais: readonly SobrescritaConfiguracao[] = [],
) => {
  const sobrescritas = new Map(
    iniciais.map((registro) => [
      indexar({ chave: registro.dado.chave, alvo: registro.alvo }),
      registro,
    ]),
  );

  const resolver = ({
    chave,
    contexto: { empresaId, recorte, alunoId },
  }: LerConfiguracao): ConfiguracaoResolvida => {
    const alvos: AlvoConfiguracao[] = [
      { camada: "global" },
      { camada: "empresa", empresaId },
    ];
    if (recorte?.camada === "turma") {
      alvos.push({ camada: "turma", empresaId, turmaId: recorte.id });
    }
    if (recorte?.camada === "trilha") {
      alvos.push({ camada: "trilha", empresaId, trilhaId: recorte.id });
    }
    if (alunoId !== null) {
      alvos.push({ camada: "aluno", empresaId, alunoId });
    }

    const padrao: PassoConfiguracao = {
      dado: padroesConfiguracao[chave],
      alvo: { camada: "padrao" },
      origem: { tipo: "codigo" },
      expiraEm: null,
      textoVisivel: null,
    };
    const agora = Date.now();
    const cadeia: PassoConfiguracao[] = [padrao];
    let vencedora: PassoConfiguracao = padrao;
    for (const alvo of alvos) {
      const registro = sobrescritas.get(indexar({ chave, alvo }));
      if (
        registro !== undefined &&
        (registro.expiraEm === null || Date.parse(registro.expiraEm) > agora)
      ) {
        cadeia.push(registro);
        vencedora = registro;
      }
    }
    return { vencedora, cadeia };
  };

  const lerBemEstarLigado: LerBemEstarLigado = async ({ empresaId }) => {
    const { vencedora } = resolver({
      chave: "bemEstarLigado",
      contexto: { empresaId, recorte: null, alunoId: null },
    });
    if (vencedora.dado.chave !== "bemEstarLigado") {
      throw new Error(
        "Resolução da configuração de bem-estar retornou outra chave",
      );
    }
    return vencedora.dado;
  };

  const registrarAlteracao = (
    { alvo, chave }: IdentificadorSobrescrita,
    acao: "gravada" | "removida",
  ) => {
    const agora = new Date();
    if (alvo.camada === "global") {
      saida.registrarConfiguracaoGlobal(agora, { alvo, chave, acao });
      return;
    }
    saida.registrar(alvo.empresaId, agora, {
      tipo: "configuracao.alterada",
      payload: { alvo, chave, acao },
    });
  };

  const router = {
    ler: comSessaoOuChaveApi(configuracaoContrato.ler).handler(
      ({ context, input, errors }) => {
        if (
          autorizar(context.credencial, "ler", input.contexto.empresaId) ===
          null
        ) {
          throw errors.SEM_PERMISSAO();
        }
        return resolver(input);
      },
    ),
    gravar: comSessaoOuChaveApi(configuracaoContrato.gravar).handler(
      ({ context, input, errors }) => {
        const { alvo, dado } = input;
        const origem = autorizar(
          context.credencial,
          "alterar",
          alvo.camada === "global" ? null : alvo.empresaId,
        );
        if (origem === null) {
          throw errors.SEM_PERMISSAO();
        }
        const registro: SobrescritaConfiguracao = { ...input, origem };
        const entrada = { chave: dado.chave, alvo };
        sobrescritas.set(indexar(entrada), registro);
        registrarAlteracao(entrada, "gravada");
        return registro;
      },
    ),
    remover: comSessaoOuChaveApi(configuracaoContrato.remover).handler(
      ({ context, input, errors }) => {
        const { alvo } = input;
        if (
          autorizar(
            context.credencial,
            "alterar",
            alvo.camada === "global" ? null : alvo.empresaId,
          ) === null
        ) {
          throw errors.SEM_PERMISSAO();
        }
        const removida = sobrescritas.delete(indexar(input));
        if (removida) registrarAlteracao(input, "removida");
        return { removida };
      },
    ),
  };
  return { router, lerBemEstarLigado };
};
