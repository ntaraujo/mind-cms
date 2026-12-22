import {
  contrato,
  cursoIdSchema,
  empresaIdSchema,
  jornadaIdSchema,
  type Empresa,
  type EmpresaId,
  type ContextoAutenticado,
} from "@mind/contrato";
import { Effect } from "effect";

import type { criarDefinidores } from "./contexto";
import type { SaidaEventos } from "./saida";

const lumen: Empresa = {
  id: empresaIdSchema.parse("empresa-lumen"),
  nome: "Lumen Energia",
  pacote: {
    jornadas: [jornadaIdSchema.parse("jornada-flow")],
    cursos: [cursoIdSchema.parse("curso-produtividade-sustentavel-e-burnout")],
  },
  retencao: { conversasTutorDias: 30 },
};
const ponte: Empresa = {
  id: empresaIdSchema.parse("empresa-ponte"),
  nome: "Ponte Seguros",
  pacote: {
    jornadas: [jornadaIdSchema.parse("jornada-mastery")],
    cursos: [cursoIdSchema.parse("curso-riscos-psicossociais-no-trabalho")],
  },
  retencao: { conversasTutorDias: 90 },
};
/**
 * Clientes sem contas: só nome, pacote e retenção, para a lista da equipe da
 * plataforma mostrar pacotes de formas diferentes. Ninguém entra por elas.
 */
const atlas: Empresa = {
  id: empresaIdSchema.parse("empresa-atlas"),
  nome: "Atlas Logística",
  pacote: {
    jornadas: [jornadaIdSchema.parse("jornada-focus")],
    cursos: [],
  },
  retencao: { conversasTutorDias: 60 },
};
const clara: Empresa = {
  id: empresaIdSchema.parse("empresa-clara"),
  nome: "Clara Saúde",
  pacote: {
    jornadas: [],
    cursos: [
      cursoIdSchema.parse("curso-conversas-dificeis"),
      cursoIdSchema.parse("curso-significado-no-trabalho"),
      cursoIdSchema.parse("curso-seguranca-psicologica-na-pratica"),
    ],
  },
  retencao: { conversasTutorDias: 15 },
};
const vertice: Empresa = {
  id: empresaIdSchema.parse("empresa-vertice"),
  nome: "Vértice Engenharia",
  pacote: {
    jornadas: [
      jornadaIdSchema.parse("jornada-flow"),
      jornadaIdSchema.parse("jornada-focus"),
      jornadaIdSchema.parse("jornada-mastery"),
    ],
    cursos: [],
  },
  retencao: { conversasTutorDias: 180 },
};
/** As empresas com que o mock sobe. O pacote de cada uma decide o catálogo do aluno. */
export const empresasIniciais: readonly Empresa[] = [
  lumen,
  ponte,
  atlas,
  clara,
  vertice,
];

export type EmpresasMock = Map<EmpresaId, Empresa>;

export const pacoteDaEmpresa = ({ jornadas, cursos }: Empresa["pacote"]) => ({
  jornadas: [...jornadas],
  cursos: [...cursos],
});

const retencaoDaEmpresa = ({ conversasTutorDias }: Empresa["retencao"]) => ({
  conversasTutorDias,
});

const apresentarEmpresa = ({ id, nome, pacote, retencao }: Empresa) => ({
  id,
  nome,
  pacote: pacoteDaEmpresa(pacote),
  retencao: retencaoDaEmpresa(retencao),
});

export const criarMockEmpresas = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  empresas: EmpresasMock,
  saida: SaidaEventos,
) => {
  const rotas = contrato.empresas;
  const registrarNegacao = (
    contexto: ContextoAutenticado,
    recurso: keyof typeof rotas,
  ) => {
    saida.registrar(contexto.empresaId, new Date(), {
      tipo: "auditoria.registro_solicitado",
      payload: {
        usuarioId: contexto.usuarioId,
        acao: "acesso_negado",
        recurso: `empresas.${recurso}`,
      },
    });
  };

  return {
    existe: autenticada(rotas.existe).handler(({ context, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma")) {
            registrarNegacao(context, "existe");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          return empresas.has(input.empresaId);
        }),
      ),
    ),
    listar: autenticada(rotas.listar).handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma")) {
            registrarNegacao(context, "listar");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          return [...empresas.values()]
            .map(apresentarEmpresa)
            .sort(
              (a, b) =>
                a.nome.localeCompare(b.nome) || a.id.localeCompare(b.id),
            );
        }),
      ),
    ),
    criar: autenticada(rotas.criar).handler(({ context, errors, input }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma")) {
            registrarNegacao(context, "criar");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          const empresa: Empresa = {
            id: empresaIdSchema.parse(crypto.randomUUID()),
            nome: input.nome,
            pacote: pacoteDaEmpresa(input.pacote),
            retencao: retencaoDaEmpresa(input.retencao),
          };
          saida.registrarComFato(
            empresa.id,
            new Date(),
            { tipo: "empresa.criada", payload: empresa },
            () => {
              empresas.set(empresa.id, empresa);
            },
          );
          return apresentarEmpresa(empresa);
        }),
      ),
    ),
    alterarPacote: autenticada(rotas.alterarPacote).handler(
      ({ context, errors, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("plataforma")) {
              registrarNegacao(context, "alterarPacote");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            const empresa = empresas.get(input.empresaId);
            if (empresa === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            const pacote = pacoteDaEmpresa(input.pacote);
            saida.registrarComFato(
              empresa.id,
              new Date(),
              {
                tipo: "pacote.alterado",
                payload: { empresaId: empresa.id, pacote },
              },
              () => {
                empresas.set(empresa.id, { ...empresa, pacote });
              },
            );
            return pacoteDaEmpresa(pacote);
          }),
        ),
    ),
    alterarRetencao: autenticada(rotas.alterarRetencao).handler(
      ({ context, errors, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("plataforma")) {
              registrarNegacao(context, "alterarRetencao");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            const empresa = empresas.get(input.empresaId);
            if (empresa === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            empresas.set(input.empresaId, {
              ...empresa,
              retencao: input.retencao,
            });
            return retencaoDaEmpresa(input.retencao);
          }),
        ),
    ),
    configuracao: autenticada(rotas.configuracao).handler(
      ({ context, errors }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (
              !context.papeis.includes("admin") &&
              !context.papeis.includes("aluno")
            ) {
              registrarNegacao(context, "configuracao");
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            }
            const empresa = empresas.get(context.empresaId);
            if (empresa === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            return {
              pacote: pacoteDaEmpresa(empresa.pacote),
              retencao: retencaoDaEmpresa(empresa.retencao),
            };
          }),
        ),
    ),
    propria: autenticada(rotas.propria).handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("admin")) {
            registrarNegacao(context, "propria");
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          }
          const empresa = empresas.get(context.empresaId);
          if (empresa === undefined)
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          return apresentarEmpresa(empresa);
        }),
      ),
    ),
  };
};
