import {
  checkinIdSchema,
  contrato,
  finalidadeCheckinBemEstar,
  sinalDeCheckinConfirmado,
  perguntaBemEstarIdSchema,
  questionarioBemEstarIdSchema,
  type CheckinRegistrado,
  type ClienteContrato,
  type ConsentimentoId,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoDominio,
  type EventoDominioId,
  type JornadaId,
  type LerBemEstarLigado,
  type PerguntaBemEstarId,
  type Pilar,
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

const escala = {
  minimo: 1,
  maximo: 5,
  rotuloMinimo: "Discordo totalmente",
  rotuloMaximo: "Concordo totalmente",
};

const perguntas: readonly [Pilar, string][] = [
  ["flow", "Consigo pensar com clareza quando a pressão aumenta."],
  ["flow", "Termino a semana com energia para a vida fora do trabalho."],
  ["flow", "Consigo proteger momentos de foco no meu dia."],
  ["flow", "Quando erro, consigo seguir em frente sem me culpar por dias."],
  ["flow", "Tenho conversas difíceis em vez de adiá-las."],
  ["focus", "Vejo sentido no trabalho que faço."],
  ["focus", "Meu volume de trabalho cabe no tempo que tenho."],
  ["focus", "Sei o que é prioridade nesta semana."],
  ["focus", "Consigo desligar do trabalho no fim do dia."],
  ["focus", "Tenho autonomia para decidir como faço o meu trabalho."],
  ["mastery", "No meu time, é seguro admitir um erro."],
  ["mastery", "Posso discordar da liderança sem medo de represália."],
  ["mastery", "Recebo feedback que me ajuda a melhorar."],
  ["mastery", "As pessoas do time pedem ajuda umas às outras."],
  ["mastery", "Combinados do time são cumpridos sem precisar de cobrança."],
];

/** O questionário ativo, como dado: perguntas, escala e o pilar de cada uma. */
const questionario: QuestionarioBemEstar = {
  id: questionarioBemEstarIdSchema.parse("questionario-bem-estar-2026"),
  titulo: "Como você está agora",
  perguntas: perguntas.map(([pilar, texto], indice) => ({
    id: perguntaBemEstarIdSchema.parse(
      `pergunta-${pilar}-${String(indice + 1).padStart(2, "0")}`,
    ),
    pilar,
    texto,
    escala,
  })),
};

interface CheckinMock {
  readonly empresaId: EmpresaId;
  readonly registro: CheckinRegistrado;
  readonly usuarioId: UsuarioId;
  readonly respostas: ReadonlyMap<PerguntaBemEstarId, number>;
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
    readonly lerBemEstarLigado: LerBemEstarLigado;
    readonly privacidade: Pick<
      ClienteContrato["privacidade"],
      "minhaPrivacidade"
    >;
  },
) => {
  const { saida, privacidade, lerBemEstarLigado } = dependencias;
  const checkins: CheckinMock[] = [];
  const { observacoes, temas } = semearAgregadosBemEstarMock(new Date());
  const conclusoes = new Map<
    string,
    { jornadaId: JornadaId; concluidaEm: string }
  >();
  const processados = new Set<EventoDominioId>();
  const chave = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    JSON.stringify([empresaId, usuarioId]);
  const checkinsDe = (empresaId: EmpresaId, usuarioId: UsuarioId) =>
    checkins.filter(
      (item) => item.empresaId === empresaId && item.usuarioId === usuarioId,
    );

  const consumir = (evento: EventoDominio) => {
    if (evento.tipo === "usuario.removido" && !processados.has(evento.id)) {
      processados.add(evento.id);
      const {
        empresa,
        payload: { usuarioId },
      } = evento;
      for (const registros of [checkins, observacoes, temas]) {
        for (let indice = registros.length - 1; indice >= 0; indice -= 1) {
          const registro = registros[indice];
          if (
            registro !== undefined &&
            registro.empresaId === empresa &&
            registro.usuarioId === usuarioId
          )
            registros.splice(indice, 1);
        }
      }
      conclusoes.delete(chave(empresa, usuarioId));
      return;
    }
    if (evento.tipo !== "trilha.concluida" || processados.has(evento.id)) {
      return;
    }
    processados.add(evento.id);
    const {
      empresa,
      ocorridoEm,
      payload: { usuarioId, jornadaId },
    } = evento;
    const pessoa = chave(empresa, usuarioId);
    const anterior = conclusoes.get(pessoa);
    if (anterior === undefined || ocorridoEm > anterior.concluidaEm) {
      conclusoes.set(pessoa, { jornadaId, concluidaEm: ocorridoEm });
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
    const inicial = meus.find((item) => item.registro.momento === "inicial");
    if (inicial === undefined) {
      return { momento: "inicial", jornadaId: null };
    }
    if (meus.some((item) => item.registro.momento === "final")) return null;
    const conclusao = conclusoes.get(chave(empresaId, usuarioId));
    return conclusao === undefined ||
      conclusao.concluidaEm < inicial.registro.respondidoEm
      ? null
      : { momento: "final", jornadaId: conclusao.jornadaId };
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
        const respostas = new Map<PerguntaBemEstarId, number>();
        const totais: Record<Pilar, { soma: number; quantidade: number }> = {
          flow: { soma: 0, quantidade: 0 },
          focus: { soma: 0, quantidade: 0 },
          mastery: { soma: 0, quantidade: 0 },
        };
        for (const resposta of input.respostas) {
          const pergunta = questionario.perguntas.find(
            (item) => item.id === resposta.perguntaId,
          );
          if (
            pergunta === undefined ||
            respostas.has(resposta.perguntaId) ||
            resposta.valor < pergunta.escala.minimo ||
            resposta.valor > pergunta.escala.maximo
          ) {
            throw errors.ENTRADA_INVALIDA({
              message: "Resposta fora do questionário ou da escala",
            });
          }
          respostas.set(resposta.perguntaId, resposta.valor);
          const pilar = totais[pergunta.pilar];
          pilar.soma += resposta.valor;
          pilar.quantidade += 1;
        }
        if (respostas.size !== questionario.perguntas.length) {
          throw errors.ENTRADA_INVALIDA({
            message: "Responda todas as perguntas do check-in",
          });
        }
        const { empresaId, usuarioId } = context;
        const { momento, jornadaId } = pendente;
        const media = ({ soma, quantidade }: (typeof totais)[Pilar]) =>
          soma / quantidade;
        const resultados = {
          flow: media(totais.flow),
          focus: media(totais.focus),
          mastery: media(totais.mastery),
        };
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
          respostas,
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
