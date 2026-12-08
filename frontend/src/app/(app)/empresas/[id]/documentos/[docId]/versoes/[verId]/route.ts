import { NextResponse, type NextRequest } from "next/server";
import { isUuid, proxyDownload } from "@/lib/download";

/** Download de uma versão de documento da empresa (regras de acesso aplicadas pela API). */
export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/empresas/[id]/documentos/[docId]/versoes/[verId]">,
) {
  const { id, docId, verId } = await ctx.params;
  if (![id, docId, verId].every(isUuid)) {
    return new NextResponse("Não encontrado", { status: 404 });
  }
  return proxyDownload(`/api/v1/companies/${id}/documents/${docId}/versions/${verId}/download`);
}
