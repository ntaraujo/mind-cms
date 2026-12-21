import {
  cursoIdSchema,
  empresaIdSchema,
  jornadaIdSchema,
  type Empresa,
} from "@mind/contrato";

export const empresasDemonstracao = [
  {
    id: empresaIdSchema.parse("empresa-lumen"),
    nome: "Lumen Energia",
    pacote: {
      jornadas: [jornadaIdSchema.parse("jornada-flow")],
      cursos: [
        cursoIdSchema.parse("curso-produtividade-sustentavel-e-burnout"),
      ],
    },
    retencao: { conversasTutorDias: 30 },
  },
  {
    id: empresaIdSchema.parse("empresa-ponte"),
    nome: "Ponte Seguros",
    pacote: {
      jornadas: [jornadaIdSchema.parse("jornada-mastery")],
      cursos: [cursoIdSchema.parse("curso-riscos-psicossociais-no-trabalho")],
    },
    retencao: { conversasTutorDias: 90 },
  },
] satisfies readonly Empresa[];
