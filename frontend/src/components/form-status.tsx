"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useEffect, useRef } from "react";
import type { FormState } from "@/lib/types";
import { toast } from "./toaster";
import ui from "./ui.module.css";

/**
 * Mensagem de resultado de um formulário: aparece ao lado do botão e, no sucesso,
 * também como aviso flutuante (toast). Cada novo resultado da action gera um novo objeto
 * `state`, então o efeito dispara uma vez por envio.
 */
export function FormStatus({ state }: { state: FormState }) {
  const last = useRef<FormState | null>(null);
  useEffect(() => {
    if (last.current === state) return;
    last.current = state;
    if (state.ok) toast.success(state.ok);
  }, [state]);

  if (state.error) {
    return (
      <p role="alert" className={ui.alert}>
        <CircleAlert size={16} aria-hidden />
        {state.error}
      </p>
    );
  }
  if (state.ok) {
    return (
      <p role="status" className={ui.notice}>
        <CircleCheck size={16} aria-hidden />
        {state.ok}
      </p>
    );
  }
  return null;
}
