import {
  codigoQrSchema,
  contrato,
  escopoPresencaVideo,
  eventoAoVivoIdSchema,
  sessaoIdSchema,
  type ContextoAutenticado,
  type EmpresaId,
  type EventoAoVivoId,
  type Papel,
  type PresencaAoVivo,
  type QrSala,
  type SessaoId,
  type UsuarioId,
} from "@mind/contrato";

import type { criarDefinidores } from "./contexto";
import { historiaAoVivo, type SessaoMock } from "./eventos-ao-vivo-dados";

type Erros = {
  readonly SEM_PERMISSAO: () => Error;
  readonly NAO_ENCONTRADO: () => Error;
  readonly CONFLITO: () => Error;
};

const autorizar = (
  c: ContextoAutenticado,
  erros: Erros,
  papel: Papel | "leitura",
) => {
  if (papel === "leitura" ? c.papeis.length === 0 : !c.papeis.includes(papel)) {
    throw erros.SEM_PERMISSAO();
  }
};
const obter = <T>(dado: T | undefined, erros: Erros): T => {
  if (dado === undefined) throw erros.NAO_ENCONTRADO();
  return dado;
};
const mostrar = ({ link: _link, ...sessao }: SessaoMock) => sessao;
const ordem = <T extends { readonly inicio: string; readonly id: string }>(
  a: T,
  b: T,
) => Date.parse(a.inicio) - Date.parse(b.inicio) || a.id.localeCompare(b.id);

export const criarMockAoVivo = ({
  autenticada,
  comChaveApi,
}: ReturnType<typeof criarDefinidores>) => {
  const estadoPorEmpresa = new Map<EmpresaId, ReturnType<typeof novoEstado>>();
  const inicioDemo = Date.now();
  function novoEstado() {
    const dados = historiaAoVivo(inicioDemo);
    return { ...dados, qrSalas: new Map<SessaoId, QrSala>() };
  }
  const porEmpresa = (id: EmpresaId) => {
    const atual = estadoPorEmpresa.get(id);
    if (atual !== undefined) return atual;
    const criado = novoEstado();
    estadoPorEmpresa.set(id, criado);
    return criado;
  };
  const evento = (empresa: EmpresaId, id: EventoAoVivoId, erros: Erros) =>
    obter(
      porEmpresa(empresa).eventos.find((e) => e.id === id),
      erros,
    );
  const sessao = (empresa: EmpresaId, id: SessaoId, erros: Erros) =>
    obter(
      porEmpresa(empresa).sessoes.find((s) => s.id === id),
      erros,
    );
  const janela = (s: SessaoMock, erros: Erros, agora: number) => {
    const inicio = Date.parse(s.inicio);
    const fim = Date.parse(s.fim);
    if (s.sala === null || agora < inicio || agora >= fim)
      throw erros.CONFLITO();
    return { inicio, fim };
  };
  const presenca = (
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    nova: PresencaAoVivo,
  ) => {
    const { presencas } = porEmpresa(empresaId);
    const atual = presencas.find(
      (p) => p.usuarioId === usuarioId && p.presenca.sessaoId === nova.sessaoId,
    );
    if (atual === undefined) {
      presencas.push({ usuarioId, presenca: nova });
      return nova;
    }
    const { duracaoSegundos } = nova;
    if (
      duracaoSegundos !== null &&
      (atual.presenca.duracaoSegundos === null ||
        duracaoSegundos > atual.presenca.duracaoSegundos)
    ) {
      atual.presenca = { ...atual.presenca, duracaoSegundos };
    }
    return atual.presenca;
  };

  const a = contrato.eventosAoVivo;
  return {
    agenda: autenticada(a.agenda).handler(({ context, errors }) => {
      autorizar(context, errors, "leitura");
      return [...porEmpresa(context.empresaId).eventos].sort(ordem);
    }),
    detalhe: autenticada(a.detalhe).handler(({ context, errors, input }) => {
      autorizar(context, errors, "leitura");
      return {
        ...evento(context.empresaId, input.eventoId, errors),
        sessoes: porEmpresa(context.empresaId)
          .sessoes.filter((s) => s.eventoId === input.eventoId)
          .sort(ordem)
          .map(mostrar),
      };
    }),
    criarEvento: autenticada(a.criarEvento).handler(
      ({ context, errors, input }) => {
        autorizar(context, errors, "plataforma");
        const novo = {
          ...input,
          id: eventoAoVivoIdSchema.parse(crypto.randomUUID()),
          inicio: new Date(input.inicio).toISOString(),
        };
        porEmpresa(context.empresaId).eventos.push(novo);
        return novo;
      },
    ),
    criarSessao: autenticada(a.criarSessao).handler(
      ({ context, errors, input }) => {
        autorizar(context, errors, "plataforma");
        evento(context.empresaId, input.eventoId, errors);
        const nova = {
          ...input,
          id: sessaoIdSchema.parse(crypto.randomUUID()),
          gravacaoId: null,
          inicio: new Date(input.inicio).toISOString(),
          fim: new Date(input.fim).toISOString(),
        };
        porEmpresa(context.empresaId).sessoes.push(nova);
        return mostrar(nova);
      },
    ),
    inscrever: autenticada(a.inscrever).handler(
      ({ context, errors, input }) => {
        autorizar(context, errors, "aluno");
        evento(context.empresaId, input.eventoId, errors);
        const { ingressos } = porEmpresa(context.empresaId);
        const atual = ingressos.find(
          (i) =>
            i.usuarioId === context.usuarioId &&
            i.ingresso.eventoId === input.eventoId,
        );
        if (atual !== undefined) return atual.ingresso;
        const ingresso = {
          eventoId: input.eventoId,
          codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
          confirmadoEm: new Date().toISOString(),
          credenciadoEm: null,
        };
        ingressos.push({ usuarioId: context.usuarioId, ingresso });
        return ingresso;
      },
    ),
    ingresso: autenticada(a.ingresso).handler(({ context, errors, input }) => {
      autorizar(context, errors, "aluno");
      return obter(
        porEmpresa(context.empresaId).ingressos.find(
          (i) =>
            i.usuarioId === context.usuarioId &&
            i.ingresso.eventoId === input.eventoId,
        ),
        errors,
      ).ingresso;
    }),
    credenciar: autenticada(a.credenciar).handler(
      ({ context, errors, input }) => {
        autorizar(context, errors, "plataforma");
        const atual = obter(
          porEmpresa(context.empresaId).ingressos.find(
            ({ ingresso }) =>
              ingresso.eventoId === input.eventoId &&
              ingresso.codigoQr === input.codigoQr,
          ),
          errors,
        );
        if (atual.ingresso.credenciadoEm === null) {
          atual.ingresso = {
            ...atual.ingresso,
            credenciadoEm: new Date().toISOString(),
          };
        }
        return atual.ingresso;
      },
    ),
    qrSala: autenticada(a.qrSala).handler(({ context, errors, input }) => {
      autorizar(context, errors, "plataforma");
      const { sessaoId } = input;
      const agora = Date.now();
      const { inicio, fim } = janela(
        sessao(context.empresaId, sessaoId, errors),
        errors,
        agora,
      );
      const { qrSalas } = porEmpresa(context.empresaId);
      const atual = qrSalas.get(sessaoId);
      if (atual !== undefined && agora < Date.parse(atual.expiraEm))
        return atual;
      const periodo = 180_000;
      const expira = Math.min(
        inicio + (Math.floor((agora - inicio) / periodo) + 1) * periodo,
        fim,
      );
      const novo = {
        sessaoId,
        codigoQr: codigoQrSchema.parse(crypto.randomUUID()),
        expiraEm: new Date(expira).toISOString(),
      };
      qrSalas.set(sessaoId, novo);
      return novo;
    }),
    registrarPresencaQr: autenticada(a.registrarPresencaQr).handler(
      ({ context, errors, input }) => {
        autorizar(context, errors, "aluno");
        const { sessaoId } = input;
        const agora = Date.now();
        janela(sessao(context.empresaId, sessaoId, errors), errors, agora);
        const vigente = porEmpresa(context.empresaId).qrSalas.get(sessaoId);
        if (
          vigente === undefined ||
          vigente.codigoQr !== input.codigoQr ||
          agora >= Date.parse(vigente.expiraEm)
        ) {
          throw errors.CONFLITO();
        }
        return presenca(context.empresaId, context.usuarioId, {
          sessaoId,
          origem: "qr_sala",
          registradaEm: new Date(agora).toISOString(),
          duracaoSegundos: null,
        });
      },
    ),
    abrirLink: autenticada(a.abrirLink).handler(
      ({ context, errors, input }) => {
        autorizar(context, errors, "aluno");
        const { link } = sessao(context.empresaId, input.sessaoId, errors);
        if (link === null) throw errors.CONFLITO();
        return {
          link,
          presenca: presenca(context.empresaId, context.usuarioId, {
            sessaoId: input.sessaoId,
            origem: "link",
            registradaEm: new Date().toISOString(),
            duracaoSegundos: null,
          }),
        };
      },
    ),
    webhookVideo: comChaveApi(a.webhookVideo).handler(
      ({ context, errors, input }) => {
        if (!context.escopos.includes(escopoPresencaVideo))
          throw errors.SEM_PERMISSAO();
        if (sessao(context.empresaId, input.sessaoId, errors).link === null)
          throw errors.CONFLITO();
        return presenca(context.empresaId, input.usuarioId, {
          sessaoId: input.sessaoId,
          origem: "webhook",
          registradaEm: new Date(input.entradaEm).toISOString(),
          duracaoSegundos: input.duracaoSegundos,
        });
      },
    ),
    anexarGravacao: autenticada(a.anexarGravacao).handler(
      ({ context, errors, input }) => {
        autorizar(context, errors, "plataforma");
        const atual = sessao(context.empresaId, input.sessaoId, errors);
        atual.gravacaoId = input.arquivoId;
        return mostrar(atual);
      },
    ),
  };
};
