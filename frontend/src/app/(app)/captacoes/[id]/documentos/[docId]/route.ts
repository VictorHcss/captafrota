import { NextResponse, type NextRequest } from "next/server";
import { isUuid, proxyDownload } from "@/lib/download";

/** Download de documento da captação (regras de acesso aplicadas pela API). */
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/captacoes/[id]/documentos/[docId]">,
) {
  const { id, docId } = await ctx.params;
  if (!isUuid(id) || !isUuid(docId)) return new NextResponse("Não encontrado", { status: 404 });
  return proxyDownload(`/api/v1/leads/${id}/documents/${docId}`);
}
