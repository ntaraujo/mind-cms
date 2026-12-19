import {
  configuracaoContrato,
  configuracaoEscoposApi,
  padroesConfiguracao,
  type AlvoConfiguracao,
  type CredencialGestao,
  type EmpresaId,
  type IdentificadorSobrescrita,
  type LerConfiguracao,
  type OrigemSobrescrita,
  type PassoConfiguracao,
  type SobrescritaConfiguracao,
} from "@mind/contrato";

import type { criarDefinidores } from "./contexto";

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

export const criarMockConfiguracao = ({
  comSessaoOuChaveApi,
}: ReturnType<typeof criarDefinidores>) => {
  const sobrescritas = new Map<string, SobrescritaConfiguracao>();

  return {
    ler: comSessaoOuChaveApi(configuracaoContrato.ler).handler(
      ({ context, input, errors }) => {
        const {
          chave,
          contexto: { empresaId, recorte, alunoId },
        }: LerConfiguracao = input;
        if (autorizar(context.credencial, "ler", empresaId) === null) {
          throw errors.SEM_PERMISSAO();
        }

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
            (registro.expiraEm === null ||
              Date.parse(registro.expiraEm) > agora)
          ) {
            cadeia.push(registro);
            vencedora = registro;
          }
        }
        return { vencedora, cadeia };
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
        sobrescritas.set(indexar({ chave: dado.chave, alvo }), registro);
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
        return { removida: sobrescritas.delete(indexar(input)) };
      },
    ),
  };
};
