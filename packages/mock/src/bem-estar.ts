import {
  checkinIdSchema,
  contrato,
  finalidadeCheckinBemEstar,
  sinalDeCheckinConfirmado,
  calcularRespostasBemEstar,
  type CheckinRegistrado,
  type ClienteContrato,
  type ConsentimentoId,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type JornadaId,
  type LerBemEstarLigado,
  type QuestionarioBemEstar,
  type ResultadoPorPilarBemEstar,
  type UsuarioId,
} from "@mind/contrato";

import {
  agregarBemEstarMock,
  semearAgregadosBemEstarMock,
} from "./bem-estar-agregados";
import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

interface CheckinMock {
  readonly empresaId: EmpresaId;
  readonly registro: CheckinRegistrado;
  readonly usuarioId: UsuarioId;
  readonly resultados: ResultadoPorPilarBemEstar;
}

/**
 * Bem-estar em memória. O check-in inicial vem no perfil; o final fica
 * pendente quando a pessoa conclui uma trilha depois dele, o que o módulo
 * sabe pelo evento `trilha.concluida`. O consentimento é lido pela rota
 * pública da Privacidade: sem ele concedido para a finalidade, o check-in
 * é recusado.
 */
export const criarMockBemEstar = (
  { autenticada }: Definidores,
  dependencias: {
    readonly saida: SaidaEventos;
    readonly questionario: QuestionarioBemEstar;
    readonly lerBemEstarLigado: LerBemEstarLigado;
    readonly privacidade: Pick<
      ClienteContrato["privacidade"],
      "minhaPrivacidade"
    >;
  },
) => {
  const { saida, privacidade, lerBemEstarLigado, questionario } = dependencias;
  const checkins: CheckinMock[] = [];
  const { observacoes, temas } = semearAgregadosBemEstarMock(new Date());
  /** Pessoas que já concluíram uma trilha após registrar o check-in inicial. */
  const habilitadosParaFinal = new Map<string, JornadaId>();
  const processados = new Set<EventoDominioId>();
  const chave = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    JSON.stringify([empresaId, usuarioId]);
  const checkinsDe = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    checkins.filter(
      (item) => item.empresaId === empresaId && item.usuarioId === usuarioId,
    );

  const apagarPessoa = (
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    registros: Array<{
      readonly empresaId: EmpresaId;
      readonly usuarioId: UsuarioId;
    }>,
  ) => {
    for (let i = registros.length - 1; i >= 0; i -= 1) {
      const registro = registros[i];
      if (
        registro?.empresaId === empresaId &&
        registro.usuarioId === usuarioId
      ) {
        registros.splice(i, 1);
      }
    }
  };

  const consumir = (evento: EventoDominio) => {
    if (processados.has(evento.id)) return;
    if (evento.tipo === "usuario.removido") {
      processados.add(evento.id);
      const {
        empresa,
        payload: { usuarioId },
      } = evento;
      apagarPessoa(empresa, usuarioId, checkins);
      apagarPessoa(empresa, usuarioId, observacoes);
      apagarPessoa(empresa, usuarioId, temas);
      habilitadosParaFinal.delete(chave(empresa, usuarioId));
      return;
    }
    if (evento.tipo === "reflexao.enviada") {
      processados.add(evento.id);
      const {
        empresa: empresaId,
        payload: { usuarioId, jornadaId, tema },
      } = evento;
      if (tema !== null)
        temas.push({
          empresaId,
          usuarioId,
          jornadaId,
          tema,
          em: evento.ocorridoEm,
        });
      return;
    }
    if (evento.tipo !== "trilha.concluida") return;
    processados.add(evento.id);
    const {
      empresa,
      ocorridoEm,
      payload: { usuarioId, jornadaId },
    } = evento;
    const inicial = checkinsDe(empresa, usuarioId).find(
      (item) => item.registro.momento === "inicial",
    );
    if (inicial !== undefined && ocorridoEm >= inicial.registro.respondidoEm) {
      const pessoa = chave(empresa, usuarioId);
      if (!habilitadosParaFinal.has(pessoa)) {
        habilitadosParaFinal.set(pessoa, jornadaId);
      }
    }
  };
  for (const evento of saida.eventos) consumir(evento);
  saida.ouvir(consumir);

  /** Vigente quando é o registro mais novo da finalidade e foi concedido. */
  const consentimentoVigente = async (consentimentoId: ConsentimentoId) => {
    const { consentimentos } = await privacidade.minhaPrivacidade();
    return consentimentos.some(
      (item) =>
        item.id === consentimentoId &&
        item.finalidade === finalidadeCheckinBemEstar &&
        item.decisao === "concedido",
    );
  };

  const momentoPendente = ({
    empresaId,
    usuarioId,
  }: ContextoAutenticado):
    | { momento: "inicial"; jornadaId: null }
    | { momento: "final"; jornadaId: JornadaId }
    | null => {
    const meus = checkinsDe(empresaId, usuarioId);
    if (!meus.some((item) => item.registro.momento === "inicial")) {
      return { momento: "inicial", jornadaId: null };
    }
    if (meus.some((item) => item.registro.momento === "final")) return null;
    const jornadaId = habilitadosParaFinal.get(chave(empresaId, usuarioId));
    return jornadaId === undefined ? null : { momento: "final", jornadaId };
  };

  const rotas = contrato.bemEstar;
  return {
    minhaEvolucao: autenticada(rotas.minhaEvolucao).handler(
      async ({ context, errors }) => {
        const { valor } = await lerBemEstarLigado(context);
        if (!valor)
          throw errors.CONFLITO({
            message: "O check-in de bem-estar está desligado na sua empresa",
          });
        const meus = checkinsDe(context.empresaId, context.usuarioId);
        const ponto = (momento: CheckinRegistrado["momento"]) => {
          const checkin = meus.find(
            (item) => item.registro.momento === momento,
          );
          return checkin === undefined
            ? null
            : { ...checkin.registro, resultados: checkin.resultados };
        };
        saida.registrar(context.empresaId, new Date(), {
          tipo: "auditoria.registro_solicitado",
          payload: {
            usuarioId: context.usuarioId,
            acao: "leitura_sensivel",
            recurso: "bemEstar.minhaEvolucao",
          },
        });
        return { inicial: ponto("inicial"), final: ponto("final") };
      },
    ),
    agregados: autenticada(rotas.agregados).handler(
      async ({ context, input, errors }) => {
        if (!context.papeis.includes("admin")) {
          saida.registrar(context.empresaId, new Date(), {
            tipo: "auditoria.registro_solicitado",
            payload: {
              usuarioId: context.usuarioId,
              acao: "acesso_negado",
              recurso: "bemEstar.agregados",
            },
          });
          throw errors.SEM_PERMISSAO();
        }
        if (Date.parse(input.inicio) > Date.parse(input.fim)) {
          throw errors.ENTRADA_INVALIDA({
            message: "O início do período não pode ser depois do fim",
          });
        }
        const { valor } = await lerBemEstarLigado(context);
        if (!valor)
          return agregarBemEstarMock(context.empresaId, input, [], []);
        return agregarBemEstarMock(
          context.empresaId,
          input,
          observacoes,
          temas,
        );
      },
    ),
    questionarioAtivo: autenticada(rotas.questionarioAtivo).handler(
      async ({ context }) => {
        const { valor } = await lerBemEstarLigado(context);
        if (!valor) return { estado: "desligado" };
        const pendente = momentoPendente(context);
        return pendente === null
          ? { estado: "em_dia" }
          : { estado: "pendente", questionario, momento: pendente.momento };
      },
    ),
    responderCheckin: autenticada(rotas.responderCheckin).handler(
      async ({ context, input, errors }) => {
        const { valor } = await lerBemEstarLigado(context);
        if (!valor) {
          throw errors.CONFLITO({
            message: "O check-in de bem-estar está desligado na sua empresa",
          });
        }
        if (!(await consentimentoVigente(input.consentimentoId))) {
          saida.registrar(context.empresaId, new Date(), {
            tipo: "auditoria.registro_solicitado",
            payload: {
              usuarioId: context.usuarioId,
              acao: "acesso_negado",
              recurso: "bemEstar.responderCheckin",
            },
          });
          throw errors.SEM_PERMISSAO({
            message: "O check-in só é guardado com o seu consentimento",
          });
        }
        if (input.questionarioId !== questionario.id) {
          throw errors.CONFLITO({
            message: "Este questionário não está ativo",
          });
        }
        const pendente = momentoPendente(context);
        if (pendente === null || pendente.momento !== input.momento) {
          throw errors.CONFLITO({
            message: "Não há check-in para responder agora",
          });
        }
        const resultados = calcularRespostasBemEstar(
          questionario,
          input.respostas,
        );
        if (resultados === null) {
          throw errors.ENTRADA_INVALIDA({
            message: "Responda todas as perguntas dentro da escala",
          });
        }
        const { empresaId, usuarioId } = context;
        const { momento, jornadaId } = pendente;
        const agora = new Date();
        const registro: CheckinRegistrado = {
          id: checkinIdSchema.parse(crypto.randomUUID()),
          momento,
          respondidoEm: agora.toISOString(),
        };
        observacoes.push({
          empresaId,
          usuarioId,
          jornadaId,
          em: registro.respondidoEm,
          resultadoPorPilar: resultados,
        });
        checkins.push({
          empresaId: context.empresaId,
          usuarioId: context.usuarioId,
          registro,
          resultados,
        });
        saida.registrar(context.empresaId, agora, {
          tipo: "checkin.respondido",
          payload: {
            checkinId: registro.id,
            usuarioId: context.usuarioId,
            questionarioId: questionario.id,
            momento,
          },
        });
        saida.registrar(empresaId, agora, {
          tipo: "sinal.recebido",
          payload: sinalDeCheckinConfirmado(usuarioId, pendente),
        });
        return registro;
      },
    ),
  };
};
