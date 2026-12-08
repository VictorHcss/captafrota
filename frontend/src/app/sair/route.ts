import { NextResponse, type NextRequest } from "next/server";
import { clearSession } from "@/lib/session";

/**
 * Encerra uma sessão inválida (token expirado, usuário desativado ou removido) e
 * leva ao login. Sem isso, o cookie antigo faria o proxy devolver /login para /,
 * deixando a página presa.
 */
export async function GET(request: NextRequest) {
  await clearSession();
  return NextResponse.redirect(new URL("/login", request.url));
}
