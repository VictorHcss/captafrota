"use server";

import { redirect } from "next/navigation";
import { ApiError, apiFetch } from "@/lib/api";
import { clearSession, setSessionToken } from "@/lib/session";
import { validateLogin } from "@/lib/validation";

// `email` volta para o formulário: o React 19 limpa os campos após a action.
export type LoginState = { error?: string; email?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const rawEmail = formData.get("email");
  const email = typeof rawEmail === "string" ? rawEmail : "";
  const parsed = validateLogin(rawEmail, formData.get("password"));
  if (!parsed.ok) return { error: parsed.error, email };

  try {
    const { access_token } = await apiFetch<{ access_token: string }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    });
    await setSessionToken(access_token);
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 422)) {
      return { error: "E-mail ou senha inválidos.", email };
    }
    return { error: "Não foi possível conectar ao servidor. Tente novamente.", email };
  }
  redirect("/");
}

export async function logout(): Promise<void> {
  await clearSession();
  redirect("/login");
}
