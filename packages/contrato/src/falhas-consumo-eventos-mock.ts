import type { FalhaIndexacaoTutorMock } from "./falhas-indexacao-tutor-mock";

export type FalhaConsumoEventoMock =
  | FalhaIndexacaoTutorMock
  | {
      readonly _tag: "FalhaConclusaoBemEstarMock";
      readonly causa: ErrorOptions["cause"];
    }
  | {
      readonly _tag: "FalhaNotificacoesMock";
      readonly causa: ErrorOptions["cause"];
    }
  | {
      readonly _tag: "FalhaPresencaProgressoMock";
      readonly causa: ErrorOptions["cause"];
    }
  | {
      readonly _tag: "FalhaRecomendacaoMock";
      readonly causa: ErrorOptions["cause"];
    };
