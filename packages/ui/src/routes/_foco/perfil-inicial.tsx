import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, LoaderCircle, Sparkles, X } from "lucide-react";

import {
  objetivoAlunoSchema,
  type ObjetivoAluno,
  type ResultadoPerfilInicial,
} from "@mind/contrato";

import { TelaErro } from "@/componentes/estados";
import { EtiquetaJornada } from "@/componentes/pilar";
import { PorQueEstouVendo } from "@/componentes/por-que";
import { TextoComTarjas } from "@/componentes/tarja";
import { TelaCheia } from "@/componentes/tela-cheia";
import { Button, buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Checkbox } from "@/componentes/ui/checkbox";
import { Input } from "@/componentes/ui/input";
import { motivoDe } from "@/lib/operacao-tela";
import { Label } from "@/componentes/ui/label";
import { RadioGroup, RadioGroupItem } from "@/componentes/ui/radio-group";
import { Textarea } from "@/componentes/ui/textarea";
import { chamar } from "@/contrato/erros";
import { comPrazo } from "@/lib/prazo";
import { juntarAoCatalogo } from "@/lib/catalogo";
import { resultadoDe } from "@/lib/operacao-tela";
import { marcarPerfilInicialPulado } from "@/lib/perfil-inicial-pulado";
import { cn } from "@/lib/utils";
import { useFiltroPrivacidade } from "@/privacidade/filtro";

export const Route = createFileRoute("/_foco/perfil-inicial")({
  loader: async ({ context: { cliente, acesso } }) => {
    // Sem a sessão, o layout mostra a falha no lugar desta tela.
    if (!acesso.ok) return { ok: false, erro: acesso.erro } as const;
    const leitura = await resultadoDe(() => comPrazo(
      40_000,
      "Prazo excedido ao carregar o perfil",
      (signal) =>
        Promise.all([
          cliente.recomendacao.perfilInicial(undefined, { signal }),
          cliente.conteudo.catalogo(undefined, { signal }),
        ]),
    ));
    if (!leitura.ok) return { ok: false, erro: leitura.falha } as const;
    const [perfilInicial, catalogo] = leitura.valor;
    return {
      ok: true,
      sessao: acesso.sessao,
      perfilInicial,
      catalogo,
    } as const;
  },
  head: () => ({ meta: [{ title: "Perfil inicial · Trilhas" }] }),
  component: TelaPerfilInicial,
});

const rotuloObjetivo: Readonly<Record<ObjetivoAluno, string>> = {
  "decidir-sob-pressao": "Decidir com mais calma sob pressão",
  "proteger-o-foco": "Proteger o meu foco",
  "reencontrar-sentido": "Reencontrar sentido no trabalho",
  "ritmo-sustentavel": "Ter um ritmo de trabalho que dure",
  "fortalecer-o-time": "Fortalecer o meu time",
  "dar-e-receber-feedback": "Dar e receber feedback",
};

/** O tempo por semana vira a meta semanal de aulas do Progresso. */
const opcoesTempo = [
  { aulas: 2, rotulo: "Uns 20 minutos", detalhe: "2 aulas por semana" },
  { aulas: 4, rotulo: "Uns 40 minutos", detalhe: "4 aulas por semana" },
  { aulas: 6, rotulo: "Cerca de 1 hora", detalhe: "6 aulas por semana" },
  { aulas: 10, rotulo: "Umas 2 horas", detalhe: "10 aulas por semana" },
];

const MAXIMO_OBJETIVOS = 3;

type Passo = "sobre" | "tempo" | "desafio";
const PASSOS: readonly Passo[] = ["sobre", "tempo", "desafio"];

function Moldura({
  passo,
  titulo,
  descricao,
  children,
}: {
  passo: Passo;
  titulo: string;
  descricao: string;
  children: ReactNode;
}) {
  const posicao = PASSOS.indexOf(passo) + 1;
  return (
    <section className="flex animate-revelar flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="rotulo">
          Passo {posicao} de {PASSOS.length}
        </p>
        <div aria-hidden className="grid h-1.5 max-w-sm grid-cols-3 gap-1.5">
          {PASSOS.map((item, indice) => (
            <span
              key={item}
              className={cn(
                "rounded-pilula",
                indice < posicao ? "bg-dark" : "bg-muted",
              )}
            />
          ))}
        </div>
        <h2 className="text-titulo-3 md:text-titulo-2">{titulo}</h2>
        <p className="leitura text-muted-foreground">{descricao}</p>
      </div>
      {children}
    </section>
  );
}

/** A resposta aberta é coberta no aparelho antes de sair dele. */
/** O filtro de privacidade não cobriu o texto; a causa é a original. */
function Desafio({
  texto,
  setTexto,
  enviando,
  aoEnviar,
}: {
  texto: string;
  setTexto: (valor: string) => void;
  enviando: boolean;
  aoEnviar: (desafio: string | null) => void;
}) {
  const { estado, proteger, tentarDeNovo } = useFiltroPrivacidade();
  const [protegido, setProtegido] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const id = useId();
  const vazio = texto.trim() === "";

  const enviar = async () => {
    if (vazio) {
      aoEnviar(null);
      return;
    }
    setErro(null);
    const resultado = await proteger(texto.trim());
    if (!resultado.ok) {
      setErro(
        `Não conseguimos cobrir os dados pessoais do texto, então nada foi enviado: ${motivoDe(resultado.falha)}. Tente de novo.`,
      );
      return;
    }
    setProtegido(resultado.valor.texto);
    aoEnviar(resultado.valor.texto);
  };

  return (
    <div className="flex flex-col gap-3">
      <Label htmlFor={id} className="font-bold">
        Qual desafio você vive agora no trabalho?
      </Label>
      <Textarea
        id={id}
        value={texto}
        maxLength={1000}
        onChange={(evento) => setTexto(evento.target.value)}
        placeholder="Ex.: muitas reuniões e pouco tempo para pensar."
      />
      <p className="text-sm text-muted-foreground">
        Opcional. O texto não fica guardado: ele só escolhe um tema, e nomes,
        documentos e contatos são cobertos neste aparelho antes de enviar.
      </p>
      {vazio || estado.fase !== "falhou" ? null : (
        <div role="alert" className="flex flex-col gap-2 text-sm">
          <p className="font-bold">
            Não conseguimos preparar o filtro de privacidade: {estado.motivo}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={tentarDeNovo}
          >
            Tentar de novo
          </Button>
          <p>Você pode apagar o texto e seguir sem a pergunta aberta.</p>
        </div>
      )}
      {protegido === null ? null : (
        <div className="rounded-quadro bg-card p-4 text-sm">
          <p className="font-bold">O que foi enviado</p>
          <TextoComTarjas texto={protegido} className="text-muted-foreground" />
        </div>
      )}
      {erro === null ? null : (
        <p role="alert" className="text-sm font-bold text-destructive">
          {erro}
        </p>
      )}
      <div>
        <Button
          onClick={() => void enviar()}
          disabled={enviando || (!vazio && estado.fase === "falhou")}
        >
          {enviando ? (
            <LoaderCircle aria-hidden className="animate-spin" />
          ) : (
            <Sparkles aria-hidden />
          )}
          Ver a trilha sugerida
        </Button>
      </div>
    </div>
  );
}

type DadosPerfilInicial = Extract<
  (typeof Route)["types"]["loaderData"],
  { ok: true }
>;

function Resultado({
  resultado,
  catalogo,
}: {
  resultado: ResultadoPerfilInicial;
  catalogo: DadosPerfilInicial["catalogo"];
}) {
  const { cliente } = Route.useRouteContext();
  return (
    <section className="flex animate-revelar flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="rotulo">Pronto</p>
        <h2 className="text-titulo-2">Sua trilha sugerida</h2>
      </div>
      {juntarAoCatalogo([resultado.sugestao], catalogo.jornadas).map(
        ({ curso, jornada }) => (
          <Card key={curso.id} className="gap-4 md:p-8">
            <EtiquetaJornada
              pilar={jornada.pilar}
              nome={jornada.nome}
              tema={jornada.tema}
            />
            <h3 className="text-titulo-3 md:text-titulo-2">{curso.titulo}</h3>
            <p className="leitura rounded-quadro bg-cinza-50 p-4">
              <span className="font-bold">Por quê: </span>
              {resultado.sugestao.motivo}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/cursos/$cursoId"
                params={{ cursoId: curso.id }}
                className={buttonVariants({ variant: "default" })}
              >
                Ver o curso
                <ArrowRight aria-hidden />
              </Link>
              <Link
                to="/inicio"
                className={buttonVariants({ variant: "outline" })}
              >
                Ir para o início
              </Link>
              <PorQueEstouVendo
                forma="botao"
                cliente={cliente}
                itemId={`sugestao:${curso.id}`}
                origem={resultado.sugestao.origem}
                titulo="Por que esta sugestão"
                item={curso.titulo}
                motivo={resultado.sugestao.motivo}
              />
            </div>
          </Card>
        ),
      )}
    </section>
  );
}

function TelaPerfilInicial() {
  const dados = Route.useLoaderData();
  if (!dados.ok) return <TelaErro error={dados.erro} />;
  return <PerfilInicialCarregado dados={dados} />;
}

function PerfilInicialCarregado({ dados }: { dados: DadosPerfilInicial }) {
  const { perfilInicial, catalogo, sessao } = dados;
  const { cliente } = Route.useRouteContext();
  const router = useRouter();
  const anterior =
    perfilInicial.estado === "respondido" ? perfilInicial.perfil : null;
  const [passo, setPasso] = useState<Passo>("sobre");
  const [cargo, setCargo] = useState(anterior === null ? "" : anterior.cargo);
  const [lidera, setLidera] = useState<boolean | null>(
    anterior === null ? null : anterior.lidera,
  );
  const [objetivos, setObjetivos] = useState<readonly ObjetivoAluno[]>(
    anterior === null ? [] : anterior.objetivos,
  );
  const [aulasPorSemana, setAulasPorSemana] = useState<number | null>(null);
  const [desafio, setDesafio] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoPerfilInicial | null>(
    null,
  );
  const idCargo = useId();

  const sobreValido =
    cargo.trim() !== "" && lidera !== null && objetivos.length > 0;

  const alternarObjetivo = (objetivo: ObjetivoAluno, marcado: boolean) =>
    setObjetivos((atuais) =>
      marcado
        ? [...atuais, objetivo]
        : atuais.filter((item) => item !== objetivo),
    );

  const concluir = async (textoDesafio: string | null) => {
    if (lidera === null || aulasPorSemana === null) return;
    setEnviando(true);
    setErro(null);
    const meta = await chamar(
      comPrazo(40_000, "Prazo excedido ao salvar a meta semanal", (signal) =>
        cliente.progresso.definirMetaSemanal({ aulasPorSemana }, { signal }),
      ),
    );
    if (!meta.ok) {
      setEnviando(false);
      setErro(`Não conseguimos guardar o tempo por semana: ${meta.mensagem}`);
      return;
    }
    const perfil = await chamar(
      comPrazo(40_000, "Prazo excedido ao salvar o perfil", (signal) =>
        cliente.recomendacao.responderPerfilInicial(
          { cargo: cargo.trim(), lidera, objetivos, desafio: textoDesafio },
          { signal },
        ),
      ),
    );
    setEnviando(false);
    if (!perfil.ok) {
      setErro(`Não conseguimos guardar o perfil: ${perfil.mensagem}`);
      return;
    }
    setResultado(perfil.valor);
  };

  const proximo = (evento: FormEvent) => {
    evento.preventDefault();
    const indice = PASSOS.indexOf(passo);
    const seguinte = PASSOS[indice + 1];
    if (seguinte !== undefined) setPasso(seguinte);
  };
  const voltar = () => {
    const indice = PASSOS.indexOf(passo);
    const antes = PASSOS[indice - 1];
    if (antes !== undefined) setPasso(antes);
  };
  const pular = async () => {
    marcarPerfilInicialPulado(sessao.usuarioId);
    await router.navigate({ to: "/inicio" });
  };

  // Pendente, a saída é pular; quem refaz ou já terminou só fecha a tela.
  const saida =
    resultado === null && anterior === null ? (
      <Button variant="ghost" size="sm" onClick={() => void pular()}>
        Pular
        <ArrowRight aria-hidden />
      </Button>
    ) : (
      <Link
        to={resultado === null ? "/privacidade" : "/inicio"}
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        <X aria-hidden />
        Fechar
      </Link>
    );

  return (
    <TelaCheia saida={saida}>
      <div className="flex max-w-2xl flex-col gap-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-titulo-2 md:text-titulo-1">
            Conte um pouco de você<span className="text-coral">.</span>
          </h1>
          <p className="leitura text-muted-foreground">
            Opcional. Ajuda a sugerir uma trilha para você.
          </p>
        </header>

        {resultado !== null ? (
          <Resultado resultado={resultado} catalogo={catalogo} />
        ) : (
          <form onSubmit={proximo} className="flex flex-col gap-8">
            {passo === "sobre" ? (
              <Moldura
                passo="sobre"
                titulo="Sobre você"
                descricao="Usamos isto só para sugerir trilhas. Você muda quando quiser."
              >
                <div className="flex flex-col gap-2">
                  <Label htmlFor={idCargo} className="font-bold">
                    Seu cargo
                  </Label>
                  <Input
                    id={idCargo}
                    value={cargo}
                    maxLength={80}
                    onChange={(evento) => setCargo(evento.target.value)}
                    autoComplete="organization-title"
                  />
                </div>
                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-3 font-bold">
                    Você lidera um time?
                  </legend>
                  <RadioGroup
                    value={lidera === null ? "" : lidera ? "sim" : "nao"}
                    onValueChange={(valor) => setLidera(valor === "sim")}
                    className="flex gap-3"
                  >
                    {[
                      { valor: "sim", rotulo: "Sim" },
                      { valor: "nao", rotulo: "Não" },
                    ].map((opcao) => (
                      <label
                        key={opcao.valor}
                        className="flex min-h-12 cursor-pointer items-center gap-3 rounded-pilula bg-card px-5 font-bold"
                      >
                        <RadioGroupItem value={opcao.valor} />
                        {opcao.rotulo}
                      </label>
                    ))}
                  </RadioGroup>
                </fieldset>
                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-1 font-bold">
                    O que você quer trabalhar agora?
                  </legend>
                  <p className="text-sm text-muted-foreground">
                    Escolha até {MAXIMO_OBJETIVOS}.
                  </p>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {objetivoAlunoSchema.options.map((objetivo) => {
                      const marcado = objetivos.includes(objetivo);
                      const cheio =
                        !marcado && objetivos.length >= MAXIMO_OBJETIVOS;
                      return (
                        <li key={objetivo}>
                          <label
                            className={cn(
                              "flex min-h-14 cursor-pointer items-center gap-3 rounded-quadro bg-card px-4 py-3 font-bold",
                              cheio && "cursor-not-allowed opacity-50",
                            )}
                          >
                            <Checkbox
                              checked={marcado}
                              disabled={cheio}
                              onCheckedChange={(valor) =>
                                alternarObjetivo(objetivo, valor === true)
                              }
                            />
                            {rotuloObjetivo[objetivo]}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              </Moldura>
            ) : null}

            {passo === "tempo" ? (
              <Moldura
                passo="tempo"
                titulo="Quanto tempo você tem por semana?"
                descricao="Vira a sua meta semanal. Faltar um dia não zera nada, e não há ranking."
              >
                <RadioGroup
                  value={aulasPorSemana === null ? "" : String(aulasPorSemana)}
                  onValueChange={(valor) => setAulasPorSemana(Number(valor))}
                  className="grid gap-2 sm:grid-cols-2"
                  aria-label="Tempo por semana"
                >
                  {opcoesTempo.map((opcao) => (
                    <label
                      key={opcao.aulas}
                      className="flex min-h-16 cursor-pointer items-center gap-3 rounded-quadro bg-card px-4 py-3"
                    >
                      <RadioGroupItem value={String(opcao.aulas)} />
                      <span className="flex flex-col">
                        <span className="font-bold">{opcao.rotulo}</span>
                        <span className="text-sm text-muted-foreground">
                          {opcao.detalhe}
                        </span>
                      </span>
                    </label>
                  ))}
                </RadioGroup>
              </Moldura>
            ) : null}

            {passo === "desafio" ? (
              <Moldura
                passo="desafio"
                titulo="Uma pergunta aberta"
                descricao="Em uma ou duas frases. Ela ajuda a escolher entre as trilhas do seu pacote."
              >
                <Desafio
                  texto={desafio}
                  setTexto={setDesafio}
                  enviando={enviando}
                  aoEnviar={(texto) => void concluir(texto)}
                />
              </Moldura>
            ) : null}

            {erro === null ? null : (
              <p role="alert" className="font-bold text-destructive">
                {erro}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              {passo === "sobre" ? null : (
                <Button type="button" variant="outline" onClick={voltar}>
                  <ArrowLeft aria-hidden />
                  Voltar
                </Button>
              )}
              {passo === "desafio" ? null : (
                <Button
                  type="submit"
                  disabled={
                    (passo === "sobre" && !sobreValido) ||
                    (passo === "tempo" && aulasPorSemana === null)
                  }
                >
                  Continuar
                  <ArrowRight aria-hidden />
                </Button>
              )}
            </div>
          </form>
        )}
      </div>
    </TelaCheia>
  );
}
