import { useId, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Camera, Check, LoaderCircle, TriangleAlert } from "lucide-react";

import { codigoQrSchema, type IngressoAoVivo } from "@mind/contrato";

import {
  CabecalhoTela,
  classeSelecao,
} from "@/componentes/estrutura-plataforma";
import { EstadoVazio } from "@/componentes/estados";
import { SeletorEmpresa } from "@/componentes/seletor-empresa";
import { buttonVariants } from "@/componentes/ui/button";
import { Card } from "@/componentes/ui/card";
import { Label } from "@/componentes/ui/label";
import { enviarFormulario } from "@/lib/envio-formulario";
import { empresaEscolhida, lerEmpresaAlvo } from "@/lib/empresa-alvo";
import { situacaoDoEvento } from "@/lib/eventos";
import { formatarDiaEHora, formatarHora } from "@/lib/formato";
import { lerQrDaFoto } from "@/lib/qr-foto";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plataforma/credenciamento")({
  validateSearch: lerEmpresaAlvo,
  loaderDeps: ({ search }) => ({ empresa: empresaEscolhida(search) }),
  loader: async ({ context: { cliente }, deps: { empresa } }) => {
    const [empresas, agenda] = await Promise.all([
      cliente.empresas.listar(),
      empresa === null
        ? Promise.resolve([])
        : cliente.eventosAoVivo.agenda({ empresaId: empresa }),
    ]);
    // O contrato não fecha o credenciamento no fim do evento, então nenhum
    // evento sai da lista: os que já terminaram pelo horário ficam num grupo
    // à parte, no fim.
    const agora = new Date();
    const comSituacao = agenda.map((evento) => ({
      ...evento,
      encerrado: situacaoDoEvento(evento, agora) === "encerrado",
    }));
    return {
      empresas,
      eventos: [
        ...comSituacao.filter((evento) => !evento.encerrado),
        ...comSituacao.filter((evento) => evento.encerrado),
      ],
    };
  },
  head: () => ({ meta: [{ title: "Credenciamento · Plataforma · Trilhas" }] }),
  component: TelaCredenciamento,
});

/**
 * O contrato devolve o mesmo ingresso na primeira entrada e nas seguintes.
 * Uma entrada é repetida quando já apareceu nesta tela ou quando o horário
 * do servidor é bem anterior à leitura; a folga cobre relógios diferentes
 * entre o aparelho e o servidor. O horário mostrado é sempre o do servidor.
 */
const folgaRelogioMs = 5 * 60 * 1000;

/** O que a entrada viu em cada leitura, a mais recente primeiro. */
type Leitura = { readonly numero: number } & (
  | {
      readonly tipo: "credenciado";
      readonly ingresso: IngressoAoVivo;
      readonly jaEstava: boolean;
    }
  | { readonly tipo: "recusado"; readonly motivo: string }
);
type NovaLeitura =
  | Omit<Extract<Leitura, { tipo: "credenciado" }>, "numero">
  | Omit<Extract<Leitura, { tipo: "recusado" }>, "numero">;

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
  const registrar = (leitura: NovaLeitura) =>
    setLeituras((atuais) =>
      [{ ...leitura, numero: Date.now() }, ...atuais].slice(0, 8),
    );

  const aoEscolher = async (arquivo: File) => {
    if (evento === undefined || empresa === null) return;
    setLendo(true);
    try {
      const texto = await lerQrDaFoto(arquivo);
      const codigo = codigoQrSchema.safeParse(texto);
      if (texto === null || !codigo.success) {
        registrar({
          tipo: "recusado",
          motivo:
            "Não achamos um QR de ingresso na foto. Enquadre só o QR, com boa luz.",
        });
        return;
      }
      const antes = Date.now();
      const resultado = await enviarFormulario(
        cliente.eventosAoVivo.credenciar({
          empresaId: empresa,
          eventoId: evento.id,
          codigoQr: codigo.data,
        }),
      );
      if (!resultado.ok) {
        registrar({
          tipo: "recusado",
          motivo:
            resultado.codigo === "NAO_ENCONTRADO"
              ? `Este ingresso não é de ${evento.titulo}.`
              : `Não conseguimos credenciar: ${resultado.mensagem}`,
        });
        return;
      }
      const credenciadoEm = resultado.valor.credenciadoEm;
      registrar({
        tipo: "credenciado",
        ingresso: resultado.valor,
        jaEstava:
          credenciadoEm !== null &&
          (leituras.some(
            (leitura) =>
              leitura.tipo === "credenciado" &&
              leitura.ingresso.codigoQr === resultado.valor.codigoQr,
          ) ||
            Date.parse(credenciadoEm) < antes - folgaRelogioMs),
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
          setLeituras([]);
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
                setLeituras([]);
              }}
            >
              <option value="" disabled>
                Escolha o evento
              </option>
              {eventos.some((item) => !item.encerrado) ? (
                <optgroup label="Agendados e acontecendo">
                  {eventos
                    .filter((item) => !item.encerrado)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.titulo} · {formatarDiaEHora(item.inicio)}
                      </option>
                    ))}
                </optgroup>
              ) : null}
              {eventos.some((item) => item.encerrado) ? (
                <optgroup label="Já terminaram">
                  {eventos
                    .filter((item) => item.encerrado)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.titulo} · {formatarDiaEHora(item.inicio)}
                      </option>
                    ))}
                </optgroup>
              ) : null}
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
              disabled={evento === undefined}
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
                  leitura.tipo === "credenciado" && !leitura.jaEstava
                    ? "bg-check-16"
                    : "bg-amarelo",
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-redondo bg-card">
                  {leitura.tipo === "credenciado" && !leitura.jaEstava ? (
                    <Check aria-hidden className="size-5" />
                  ) : (
                    <TriangleAlert aria-hidden className="size-5" />
                  )}
                </span>
                {leitura.tipo === "recusado"
                  ? leitura.motivo
                  : leitura.ingresso.credenciadoEm === null
                    ? "O servidor não registrou a entrada deste ingresso."
                    : leitura.jaEstava
                      ? `Este ingresso já tinha entrado às ${formatarHora(leitura.ingresso.credenciadoEm)}.`
                      : `Entrada registrada às ${formatarHora(leitura.ingresso.credenciadoEm)}.`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
