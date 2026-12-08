"use client";

import { ArrowRight, CircleAlert } from "lucide-react";
import { useActionState } from "react";
import { login, type LoginState } from "@/app/actions/auth";
import styles from "./login.module.css";

export function LoginForm({ action = login }: { action?: typeof login }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(action, {});

  return (
    <form action={formAction} className={styles.form} noValidate>
      <label className={styles.field}>
        <span>E-mail</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          placeholder="voce@empresa.com.br"
          required
          defaultValue={state.email}
        />
      </label>
      <label className={styles.field}>
        <span>Senha</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state.error && !pending && (
        <p role="alert" className={styles.error}>
          <CircleAlert size={16} aria-hidden />
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={styles.button}>
        {pending ? "Entrando…" : "Entrar"}
        {!pending && <ArrowRight size={17} aria-hidden />}
      </button>
    </form>
  );
}
