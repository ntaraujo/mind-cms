import { useId, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Camera, Check, LoaderCircle, TriangleAlert } from "lucide-react";

import {
  codigoQrSchema,
  type EmpresaId,
  type IngressoAoVivo,
} from "@mind/contrato";

import {
  CabecalhoTela,
  classeSelecao,
} from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { SeletorEmpresa } from "@/componentes/seletor-empresa";
import { buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Label } from "@/componentes/ui/label";
import {
  enviarFormulario,
  motivoDaFalha,
  lerComPrazo,
} from "@/lib/envio-formulario";
import { empresaEscolhida, lerEmpresaAlvo } from "@/lib/empresa-alvo";
import { formatarDiaEHora, formatarHora } from "@/lib/formato";
import { comPrazo } from "@/lib/prazo";
import { lerQrDaFoto } from "@/lib/qr-foto";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plataforma/credenciamento")({
  validateSearch: lerEmpresaAlvo,
  loaderDeps: ({ search }) => ({ empresa: empresaEscolhida(search) }),
  loader: async ({ context: { cliente }, deps: { empresa } }) => {
    const [empresas, agenda] = await Promise.all([
      lerComPrazo((signal) => cliente.empresas.listar(undefined, { signal })),
      empresa === null
        ? Promise.resolve([])
        : lerComPrazo((signal) =>
            cliente.eventosAoVivo.agenda({ empresaId: empresa }, { signal }),
          ),
    ]);
    // O contrato não fecha o credenciamento no fim do evento, então a tela
    // lista a agenda inteira, na ordem em que ela vem, sem julgar pelo relógio
    // do aparelho quais eventos já terminaram.
    return { empresas, eventos: agenda };
  },
  head: () => ({ meta: [{ title: "Credenciamento · Plataforma · Trilhas" }] }),
  component: TelaCredenciamento,
});

/** O que a entrada viu em cada leitura, a mais recente primeiro. */
type Leitura = {
  readonly numero: number;
  readonly empresaId: EmpresaId;
  readonly eventoId: string;
  readonly eventoTitulo: string;
} & (
  | {
      readonly tipo: "credenciado";
      readonly ingresso: IngressoAoVivo;
      /**
       * O contrato devolve o mesmo ingresso na primeira entrada e nas
       * seguintes, sem dizer qual foi. A tela só sabe se o ingresso já foi
       * lido nela; o horário mostrado é sempre o que o servidor registrou.
       */
      readonly lidoNestaTela: boolean;
    }
  | { readonly tipo: "recusado"; readonly motivo: string }
);
type NovaLeitura =
  | { readonly tipo: "credenciado"; readonly ingresso: IngressoAoVivo }
  | { readonly tipo: "recusado"; readonly motivo: string };

function TelaCredenciamento() {
  const { empresas, eventos } = Route.useLoaderData();
  const empresa = empresaEscolhida(Route.useSearch());
  const navegar = useNavigate({ from: Route.fullPath });
  const { cliente } = Route.useRouteContext();
  const id = useId();
  const [eventoId, setEventoId] = useState("");
  const [lendo, setLendo] = useState(false);
  const [leituras, setLeituras] = useState<readonly Leitura[]>([]);

  const evento = eventos.find((item) => item.id === eventoId);
  const aoEscolher = async (arquivo: File) => {
    if (evento === undefined || empresa === null) return;
    const registrar = (leitura: NovaLeitura) =>
      setLeituras((atuais) => {
        const alvo = {
          numero: Date.now(),
          empresaId: empresa,
          eventoId: evento.id,
          eventoTitulo: evento.titulo,
        };
        const registrada =
          leitura.tipo === "credenciado"
            ? {
                ...alvo,
                ...leitura,
                lidoNestaTela: atuais.some(
                  (atual) =>
                    atual.empresaId === empresa &&
                    atual.eventoId === evento.id &&
                    atual.tipo === "credenciado" &&
                    atual.ingresso.codigoQr === leitura.ingresso.codigoQr,
                ),
              }
            : { ...alvo, ...leitura };
        return [registrada, ...atuais].slice(0, 8);
      });
    setLendo(true);
    try {
      const texto = await comPrazo(
        30_000,
        "A leitura da foto ultrapassou 30 segundos.",
        () => lerQrDaFoto(arquivo),
      );
      const codigo = codigoQrSchema.safeParse(texto);
      if (texto === null || !codigo.success) {
        registrar({
          tipo: "recusado",
          motivo:
            "Não achamos um QR de ingresso na foto. Enquadre só o QR, com boa luz.",
        });
        return;
      }
      const resultado = await enviarFormulario((signal) =>
        cliente.eventosAoVivo.credenciar(
          {
            empresaId: empresa,
            eventoId: evento.id,
            codigoQr: codigo.data,
          },
          { signal },
        ),
      );
      if (!resultado.ok) {
        registrar({
          tipo: "recusado",
          motivo:
            resultado.codigo === "NAO_ENCONTRADO"
              ? `Este ingresso não é de ${evento.titulo}.`
              : motivoDaFalha("credenciar", resultado),
        });
        return;
      }
      registrar({
        tipo: "credenciado",
        ingresso: resultado.valor,
      });
    } catch (erro) {
      registrar({
        tipo: "recusado",
        motivo: `Não conseguimos ler a foto: ${erro instanceof Error ? erro.message : String(erro)}`,
      });
    } finally {
      setLendo(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <CabecalhoTela titulo="Credenciamento">
        Na entrada do evento, fotografe o QR do ingresso que a pessoa mostra no
        app.
      </CabecalhoTela>

      <SeletorEmpresa
        empresas={empresas}
        atual={empresa}
        aoEscolher={(escolhida) => {
          setEventoId("");
          void navegar({ search: { empresa: escolhida } });
        }}
      />

      {empresa === null ? (
        <EstadoVazio titulo="Escolha a empresa" nivel="h2">
          O ingresso é conferido na empresa que organiza o evento.
        </EstadoVazio>
      ) : eventos.length === 0 ? (
        <EstadoVazio titulo="Nenhum evento agendado" nivel="h2">
          Esta empresa não tem eventos na agenda.
        </EstadoVazio>
      ) : (
        <Card className="gap-5 md:p-8">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-evento`}>Evento</Label>
            <select
              id={`${id}-evento`}
              className={classeSelecao}
              value={eventoId}
              onChange={(campo) => {
                setEventoId(campo.target.value);
              }}
            >
              <option value="" disabled>
                Escolha o evento
              </option>
              {eventos.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.titulo} · {formatarDiaEHora(item.inicio)}
                </option>
              ))}
            </select>
          </div>
          <label
            htmlFor={`${id}-foto`}
            className={cn(
              buttonVariants({ variant: "default" }),
              "h-14 w-full cursor-pointer has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-dark",
              (lendo || evento === undefined) &&
                "pointer-events-none opacity-50",
            )}
          >
            {lendo ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <Camera aria-hidden />
            )}
            {lendo ? "Lendo o ingresso" : "Fotografar o QR do ingresso"}
            <input
              id={`${id}-foto`}
              type="file"
              accept="image/*"
              capture="environment"
              disabled={lendo || evento === undefined}
              className="sr-only"
              onChange={(campo) => {
                const [arquivo] =
                  campo.target.files === null ? [] : campo.target.files;
                campo.target.value = "";
                if (arquivo !== undefined) void aoEscolher(arquivo);
              }}
            />
          </label>
          {evento === undefined ? (
            <p className="text-sm font-bold">
              Escolha o evento para fotografar o ingresso.
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">
            A foto é lida neste aparelho e não é enviada; só o código do
            ingresso vai para o servidor.
          </p>
        </Card>
      )}

      {leituras.length === 0 ? null : (
        <section
          className="flex flex-col gap-3"
          aria-labelledby={`${id}-leituras`}
        >
          <h2 id={`${id}-leituras`} className="text-titulo-3">
            Últimas leituras
          </h2>
          <ul className="flex flex-col gap-3" aria-live="polite">
            {leituras.map((leitura) => (
              <li
                key={leitura.numero}
                className={cn(
                  "flex items-center gap-3 rounded-cartao p-4 font-bold",
                  leitura.tipo === "credenciado" && !leitura.lidoNestaTela
                    ? "bg-check-16"
                    : "bg-amarelo",
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-redondo bg-card">
                  {leitura.tipo === "credenciado" && !leitura.lidoNestaTela ? (
                    <Check aria-hidden className="size-5" />
                  ) : (
                    <TriangleAlert aria-hidden className="size-5" />
                  )}
                </span>
                <span>
                  Empresa: {leitura.empresaId} · Evento: {leitura.eventoTitulo}{" "}
                  ({leitura.eventoId}).{" "}
                  {leitura.tipo === "recusado"
                    ? leitura.motivo
                    : leitura.ingresso.credenciadoEm === null
                      ? "O servidor não registrou a entrada deste ingresso."
                      : leitura.lidoNestaTela
                        ? `Este ingresso já foi lido nesta tela. Entrada registrada às ${formatarHora(leitura.ingresso.credenciadoEm)}.`
                        : `Entrada registrada às ${formatarHora(leitura.ingresso.credenciadoEm)}.`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
