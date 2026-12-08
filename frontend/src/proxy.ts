import { NextResponse, type NextRequest } from "next/server";

// Mantido em sincronia com SESSION_COOKIE em src/lib/session.ts
// (este arquivo não pode importar módulos "server-only").
const SESSION_COOKIE = "cf_session";
const PUBLIC_PATHS = ["/login", "/sair"];

/**
 * Checagem otimista: só verifica a presença do cookie para evitar renderizar
 * páginas protegidas sem sessão. A validação real fica em getCurrentUser() e no backend.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!isPublic && !hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  // Quem já tem sessão não precisa ver o login. /sair sempre passa: é ele que limpa
  // uma sessão inválida.
  if (pathname === "/login" && hasSession) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Arquivos públicos (marca, ícones, manifesto) não exigem login.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|brand/|.*\\.(?:png|jpg|svg|ico|webmanifest)$).*)",
  ],
};
