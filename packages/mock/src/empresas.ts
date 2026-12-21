import {
  contrato,
  cursoIdSchema,
  empresaIdSchema,
  jornadaIdSchema,
  type Empresa,
  type EmpresaId,
} from "@mind/contrato";
import { Effect } from "effect";

import type { criarDefinidores } from "./contexto";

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
/** As empresas com que o mock sobe. O pacote de cada uma decide o catálogo do aluno. */
export const empresasIniciais: readonly Empresa[] = [lumen, ponte];

export type EmpresasMock = Map<EmpresaId, Empresa>;

export const criarMockEmpresas = (
  autenticada: ReturnType<typeof criarDefinidores>["autenticada"],
  empresas: EmpresasMock,
) => {
  const rotas = contrato.empresas;

  return {
    existe: autenticada(rotas.existe).handler(({ context, input, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma"))
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          return empresas.has(input.empresaId);
        }),
      ),
    ),
    listar: autenticada(rotas.listar).handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma"))
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          return [...empresas.values()].sort(
            (a, b) => a.nome.localeCompare(b.nome) || a.id.localeCompare(b.id),
          );
        }),
      ),
    ),
    criar: autenticada(rotas.criar).handler(({ context, errors, input }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("plataforma"))
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          const empresa = {
            id: empresaIdSchema.parse(crypto.randomUUID()),
            ...input,
          };
          empresas.set(empresa.id, empresa);
          return empresa;
        }),
      ),
    ),
    alterarPacote: autenticada(rotas.alterarPacote).handler(
      ({ context, errors, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("plataforma"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const empresa = empresas.get(input.empresaId);
            if (empresa === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            empresas.set(input.empresaId, { ...empresa, pacote: input.pacote });
            return input.pacote;
          }),
        ),
    ),
    alterarRetencao: autenticada(rotas.alterarRetencao).handler(
      ({ context, errors, input }) =>
        Effect.runPromise(
          Effect.gen(function* () {
            if (!context.papeis.includes("plataforma"))
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const empresa = empresas.get(input.empresaId);
            if (empresa === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            empresas.set(input.empresaId, {
              ...empresa,
              retencao: input.retencao,
            });
            return input.retencao;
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
            )
              return yield* Effect.fail(errors.SEM_PERMISSAO());
            const empresa = empresas.get(context.empresaId);
            if (empresa === undefined)
              return yield* Effect.fail(errors.NAO_ENCONTRADO());
            return { pacote: empresa.pacote, retencao: empresa.retencao };
          }),
        ),
    ),
    propria: autenticada(rotas.propria).handler(({ context, errors }) =>
      Effect.runPromise(
        Effect.gen(function* () {
          if (!context.papeis.includes("admin"))
            return yield* Effect.fail(errors.SEM_PERMISSAO());
          const empresa = empresas.get(context.empresaId);
          if (empresa === undefined)
            return yield* Effect.fail(errors.NAO_ENCONTRADO());
          return empresa;
        }),
      ),
    ),
  };
};
