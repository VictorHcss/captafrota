import "server-only";
import { ApiError } from "@/lib/api";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Executa uma chamada à API e converte erros esperados em mensagem para o formulário.
 * Não use redirect() dentro de `fn`: ele lança uma exceção que seria capturada aqui.
 */
export async function runApi<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof ApiError && err.status < 500) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: "Não foi possível concluir a operação. Tente novamente." };
  }
}

/** Remove a senha antes de devolver os valores ao formulário. */
export function withoutPassword(values: Record<string, string>): Record<string, string> {
  const copy = { ...values };
  delete copy.password;
  return copy;
}
