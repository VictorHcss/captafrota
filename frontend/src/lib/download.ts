import "server-only";
import { NextResponse } from "next/server";
import { getSessionToken } from "./session";

const API_URL = process.env.API_URL ?? "http://localhost:8000";
const UUID_RE = /^[0-9a-f-]{36}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/**
 * Repassa um download da API para o navegador.
 *
 * O token da API fica num cookie httpOnly que o JavaScript da página não lê, então o
 * navegador não pode chamar a API diretamente. Esta função (rodando no servidor do Next)
 * lê o cookie, chama a API — que aplica TODAS as regras de acesso — e devolve o arquivo
 * em streaming, sem guardá-lo em memória nem em disco.
 */
export async function proxyDownload(apiPath: string): Promise<NextResponse> {
  const token = await getSessionToken();
  if (!token) return new NextResponse("Não autenticado", { status: 401 });

  const upstream = await fetch(`${API_URL}${apiPath}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!upstream.ok || !upstream.body) {
    const status = upstream.status === 401 ? 401 : upstream.status === 403 ? 403 : 404;
    return new NextResponse("Documento não encontrado", { status });
  }

  const headers = new Headers({
    "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
    "Content-Disposition": upstream.headers.get("content-disposition") ?? "attachment",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
  });
  const length = upstream.headers.get("content-length");
  if (length) headers.set("Content-Length", length);
  return new NextResponse(upstream.body, { status: 200, headers });
}
