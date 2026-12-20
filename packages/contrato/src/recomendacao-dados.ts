import { cursoIdSchema } from "./ids";
import type { RegraRecomendacao } from "./recomendacao";

/** Dados de demonstração; o servidor lê as regras cadastradas no Postgres. */
export const regrasDemonstracaoRecomendacao: readonly RegraRecomendacao[] = [
  {
    id: "estresse-alto-flow",
    ordem: 10,
    condicao: {
      tipo: "indicador",
      indicador: "estresse",
      nivel: "alto",
      requerLideranca: false,
    },
    alvo: { tipo: "pilar", pilar: "flow" },
    textoVisivel: "Explore ferramentas para atravessar situações de pressão.",
  },
  {
    id: "proposito-baixo-focus",
    ordem: 20,
    condicao: {
      tipo: "indicador",
      indicador: "proposito",
      nivel: "baixo",
      requerLideranca: false,
    },
    alvo: { tipo: "pilar", pilar: "focus" },
    textoVisivel: "Explore maneiras de encontrar mais sentido no trabalho.",
  },
  {
    id: "lideranca-seguranca-baixa-mastery",
    ordem: 30,
    condicao: {
      tipo: "indicador",
      indicador: "seguranca-psicologica",
      nivel: "baixo",
      requerLideranca: true,
    },
    alvo: { tipo: "pilar", pilar: "mastery" },
    textoVisivel: "Explore práticas para fortalecer a confiança no time.",
  },
  {
    id: "objetivo-conversas-dificeis",
    ordem: 40,
    condicao: { tipo: "objetivo", objetivo: "decidir-sob-pressao" },
    alvo: {
      tipo: "curso",
      cursoId: cursoIdSchema.parse("curso-conversas-dificeis"),
    },
    textoVisivel: "Você quer decidir com mais calma sob pressão.",
  },
  {
    id: "objetivo-proteger-o-foco",
    ordem: 50,
    condicao: { tipo: "objetivo", objetivo: "proteger-o-foco" },
    alvo: {
      tipo: "curso",
      cursoId: cursoIdSchema.parse("curso-foco-e-atencao-no-trabalho-hibrido"),
    },
    textoVisivel: "Você contou que quer proteger o seu foco.",
  },
  {
    id: "objetivo-fortalecer-o-time",
    ordem: 60,
    condicao: { tipo: "objetivo", objetivo: "fortalecer-o-time" },
    alvo: {
      tipo: "curso",
      cursoId: cursoIdSchema.parse("curso-feedback-erro-e-aprendizagem"),
    },
    textoVisivel: "Combina com o seu objetivo de fortalecer o time.",
  },
  {
    id: "objetivo-ritmo-sustentavel",
    ordem: 70,
    condicao: { tipo: "objetivo", objetivo: "ritmo-sustentavel" },
    alvo: {
      tipo: "curso",
      cursoId: cursoIdSchema.parse("curso-produtividade-sustentavel-e-burnout"),
    },
    textoVisivel: "Você quer um ritmo de trabalho que dure.",
  },
  {
    id: "objetivo-reencontrar-sentido",
    ordem: 80,
    condicao: { tipo: "objetivo", objetivo: "reencontrar-sentido" },
    alvo: {
      tipo: "curso",
      cursoId: cursoIdSchema.parse("curso-produtividade-sustentavel-e-burnout"),
    },
    textoVisivel: "Você quer reencontrar sentido no trabalho.",
  },
  {
    id: "objetivo-feedback",
    ordem: 90,
    condicao: { tipo: "objetivo", objetivo: "dar-e-receber-feedback" },
    alvo: {
      tipo: "curso",
      cursoId: cursoIdSchema.parse("curso-feedback-erro-e-aprendizagem"),
    },
    textoVisivel: "Você quer dar e receber feedback com menos atrito.",
  },
];
