export type LoginInput = { email: string; password: string };

export type LoginValidation =
  | { ok: true; data: LoginInput }
  | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLogin(email: unknown, password: unknown): LoginValidation {
  const e = typeof email === "string" ? email.trim() : "";
  const p = typeof password === "string" ? password : "";
  if (!e || !p) return { ok: false, error: "Informe e-mail e senha." };
  if (!EMAIL_RE.test(e)) return { ok: false, error: "E-mail inválido." };
  return { ok: true, data: { email: e.toLowerCase(), password: p } };
}
