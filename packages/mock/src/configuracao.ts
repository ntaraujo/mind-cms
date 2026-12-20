import {
  configuracaoContrato,
  cursoIdSchema,
  empresaIdSchema,
  sobrescritaIdSchema,
  type CadeiaAtribuicao,
  type ContextoAutenticado,
  type EmpresaId,
  type GravarSobrescrita,
  type ObjetoPrioridade,
  type Sobrescrita,
  type UsuarioId,
} from "@mind/contrato";
import type { Definidores } from "./contexto";
import type { SaidaEventos } from "./saida";

const mesmoAlvo = (
  a: GravarSobrescrita["alvo"],
  b: GravarSobrescrita["alvo"],
) =>
  a.empresaId === b.empresaId &&
  (a.camada === "empresa"
    ? b.camada === "empresa"
    : b.camada === "aluno" && a.alunoId === b.alunoId);

const chaveObjeto = (objeto: ObjetoPrioridade) =>
  objeto.tipo === "curso"
    ? ["curso", objeto.cursoId]
    : ["jornada", objeto.jornadaId];

const identidadeObjeto = (registro: GravarSobrescrita) =>
  JSON.stringify([
    registro.dado.chave,
    ...chaveObjeto(registro.dado.valor.objeto),
  ]);

const dataEmDias = (inicio: Date, dias: number) => {
  const dia = new Date(inicio);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
};

const semear = (inicio: Date): readonly Sobrescrita[] =>
  [
    {
      empresa: "empresa-lumen",
      curso: "curso-conversas-dificeis",
      dias: 12,
      textoVisivel: "Pedido para todas as lideranças até o fim do ciclo",
    },
    {
      empresa: "empresa-ponte",
      curso: "curso-riscos-psicossociais-no-trabalho",
      dias: 40,
      textoVisivel: null,
    },
  ].map(({ empresa, curso, dias, textoVisivel }, indice) => ({
    id: sobrescritaIdSchema.parse(`sobrescrita-demo-${indice + 1}`),
    alvo: { camada: "empresa", empresaId: empresaIdSchema.parse(empresa) },
    dado: {
      chave: "trilhaObrigatoria",
      valor: {
        objeto: { tipo: "curso", cursoId: cursoIdSchema.parse(curso) },
        prazoEm: dataEmDias(inicio, dias),
      },
    },
    origem: { tipo: "codigo" },
    expiraEm: null,
    textoVisivel: textoVisivel,
  }));

export const criarMockConfiguracao = (inicio: Date, saida: SaidaEventos) => {
  const registros = new Map(semear(inicio).map((reg) => [reg.id, reg]));
  let sequencia = 0;
  const resolver = (empresaId: EmpresaId, alunoId: UsuarioId, agora: Date) => {
    const porObjeto = new Map<string, CadeiaAtribuicao>();
    for (const reg of registros.values()) {
      if (
        reg.alvo.empresaId !== empresaId ||
        (reg.alvo.camada === "aluno" && reg.alvo.alunoId !== alunoId) ||
        (reg.expiraEm !== null && Date.parse(reg.expiraEm) <= agora.getTime())
      ) {
        continue;
      }
      const chave = identidadeObjeto(reg);
      const anterior = porObjeto.get(chave);
      if (anterior === undefined) {
        porObjeto.set(chave, { vencedora: reg, cadeia: [reg] });
      } else if (reg.alvo.camada === "aluno") {
        porObjeto.set(chave, {
          vencedora: reg,
          cadeia: [...anterior.cadeia, reg],
        });
      } else {
        porObjeto.set(chave, {
          vencedora: anterior.vencedora,
          cadeia: [reg, ...anterior.cadeia],
        });
      }
    }
    return [...porObjeto.values()];
  };
  const efetivas = (empresaId: EmpresaId, alunoId: UsuarioId, agora: Date) =>
    resolver(empresaId, alunoId, agora).map(({ vencedora }) => vencedora);

  const rotas = (
    { autenticada }: Definidores,
    alunoDaEmpresa: (empresaId: EmpresaId, alunoId: UsuarioId) => boolean,
    objetoDaEmpresa: (
      empresaId: EmpresaId,
      objeto: ObjetoPrioridade,
    ) => boolean,
  ) => {
    const podeAdministrar = (contexto: ContextoAutenticado) =>
      contexto.papeis.includes("admin") ||
      contexto.papeis.includes("plataforma");
    const registrarNegacao = (
      contexto: ContextoAutenticado,
      rota: keyof typeof configuracaoContrato,
    ) => {
      saida.registrar(contexto.empresaId, new Date(), {
        tipo: "auditoria.registro_solicitado",
        payload: {
          usuarioId: contexto.usuarioId,
          acao: "acesso_negado",
          recurso: `configuracao.${rota}`,
        },
      });
    };
    return {
      cadeia: autenticada(configuracaoContrato.cadeia).handler(
        ({ context, input, errors }) => {
          if (!podeAdministrar(context)) {
            registrarNegacao(context, "cadeia");
            throw errors.SEM_PERMISSAO();
          }
          if (!alunoDaEmpresa(context.empresaId, input.usuarioId)) {
            throw errors.NAO_ENCONTRADO();
          }
          return resolver(
            context.empresaId,
            input.usuarioId,
            new Date(),
          ).filter(({ vencedora }) => vencedora.dado.chave === input.chave);
        },
      ),
      sobrescritas: autenticada(configuracaoContrato.sobrescritas).handler(
        ({ context, input, errors }) => {
          if (
            !podeAdministrar(context) ||
            (input.alvo !== undefined &&
              input.alvo.empresaId !== context.empresaId)
          ) {
            registrarNegacao(context, "sobrescritas");
            throw errors.SEM_PERMISSAO();
          }
          if (
            input.alvo?.camada === "aluno" &&
            !alunoDaEmpresa(context.empresaId, input.alvo.alunoId)
          ) {
            throw errors.NAO_ENCONTRADO();
          }
          return [...registros.values()].filter(
            (reg) =>
              reg.alvo.empresaId === context.empresaId &&
              (input.chave === undefined || reg.dado.chave === input.chave) &&
              (input.alvo === undefined || mesmoAlvo(reg.alvo, input.alvo)),
          );
        },
      ),
      gravarSobrescrita: autenticada(
        configuracaoContrato.gravarSobrescrita,
      ).handler(({ context, input, errors }) => {
        if (
          !podeAdministrar(context) ||
          input.alvo.empresaId !== context.empresaId
        ) {
          registrarNegacao(context, "gravarSobrescrita");
          throw errors.SEM_PERMISSAO();
        }
        if (
          (input.alvo.camada === "aluno" &&
            !alunoDaEmpresa(context.empresaId, input.alvo.alunoId)) ||
          !objetoDaEmpresa(context.empresaId, input.dado.valor.objeto)
        ) {
          throw errors.NAO_ENCONTRADO();
        }
        const anterior = [...registros.values()].find(
          (reg) =>
            mesmoAlvo(reg.alvo, input.alvo) &&
            identidadeObjeto(reg) === identidadeObjeto(input),
        );
        const origem = {
          tipo: "usuario",
          usuarioId: context.usuarioId,
        } as const;
        if (
          anterior !== undefined &&
          JSON.stringify(anterior.dado) === JSON.stringify(input.dado) &&
          anterior.expiraEm === input.expiraEm &&
          anterior.textoVisivel === input.textoVisivel &&
          anterior.origem.tipo === "usuario" &&
          anterior.origem.usuarioId === origem.usuarioId
        ) {
          return anterior;
        }
        const reg: Sobrescrita = {
          ...input,
          id:
            anterior?.id ??
            sobrescritaIdSchema.parse(`sobrescrita-${++sequencia}`),
          origem,
        };
        registros.set(reg.id, reg);
        saida.registrar(context.empresaId, new Date(), {
          tipo: "configuracao.alterada",
          payload: { id: reg.id, chave: reg.dado.chave, acao: "gravada" },
        });
        return reg;
      }),
      removerSobrescrita: autenticada(
        configuracaoContrato.removerSobrescrita,
      ).handler(({ context, input, errors }) => {
        if (!podeAdministrar(context)) {
          registrarNegacao(context, "removerSobrescrita");
          throw errors.SEM_PERMISSAO();
        }
        const reg = registros.get(input.id);
        if (reg === undefined || reg.alvo.empresaId !== context.empresaId) {
          return { removida: false };
        }
        registros.delete(input.id);
        saida.registrar(context.empresaId, new Date(), {
          tipo: "configuracao.alterada",
          payload: { id: reg.id, chave: reg.dado.chave, acao: "removida" },
        });
        return { removida: true };
      }),
    };
  };

  return { rotas, efetivas };
};
