import { NextResponse } from "next/server";
import { obterPrazosInscricaoPorArea } from "@/lib/totvs/queries";
import { listaProcessos } from "@/lib/processos";

// BFF — prazo de inscrição REAL por card (maior SPSAREAOFERTADA.DTTERMINOINSCRICAO
// entre os IDPS do grupo de cada card). Leitura SQL read-only.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const todosIdps = listaProcessos.flatMap((p) => p.psGrupo);
    const mapa = await obterPrazosInscricaoPorArea(todosIdps);

    const prazos = Object.fromEntries(
      listaProcessos.map((p) => {
        const datas = p.psGrupo
          .map((idps) => mapa.get(idps))
          .filter((d): d is Date => d != null);
        const dtFim =
          datas.length > 0
            ? new Date(Math.max(...datas.map((d) => d.getTime())))
            : null;
        const aberto = dtFim != null && dtFim.getTime() >= Date.now();
        return [p.chave, { dtFim, aberto }];
      }),
    );

    return NextResponse.json({ ok: true, prazos });
  } catch (e) {
    console.error("[processos/prazos] falha na consulta:", e);
    return NextResponse.json(
      { ok: false, erro: "indisponivel" },
      { status: 503 },
    );
  }
}
