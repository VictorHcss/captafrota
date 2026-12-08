"use client";

import { TriangleAlert } from "lucide-react";
import { type ReactNode, useRef, useState, useTransition } from "react";
import type { FormState } from "@/lib/types";
import styles from "./confirm-button.module.css";
import { toast } from "./toaster";
import ui from "./ui.module.css";

/**
 * Botão para ações sensíveis (excluir, arquivar): abre uma confirmação clara antes de agir,
 * no lugar do `confirm()` do navegador. Mostra o resultado como aviso flutuante.
 */
export function ConfirmButton({
  label,
  title,
  description,
  confirmLabel,
  action,
  danger = true,
  className,
  icon,
}: {
  label: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  action: () => Promise<FormState | void>;
  danger?: boolean;
  className?: string;
  icon?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run() {
    setError(null);
    start(async () => {
      const r = await action();
      if (r && r.error) {
        setError(r.error);
        return;
      }
      dialog.current?.close();
      if (r && r.ok) toast.success(r.ok);
    });
  }

  return (
    <>
      <button
        type="button"
        className={className ?? (danger ? ui.linkDanger : ui.linkButton)}
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        {icon}
        {label}
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby="confirm-title">
        <div className={styles.body}>
          <span className={danger ? styles.iconDanger : styles.icon} aria-hidden>
            <TriangleAlert size={20} />
          </span>
          <div>
            <h2 id="confirm-title">{title}</h2>
            <div className={styles.description}>{description}</div>
            {error && (
              <p role="alert" className={ui.alert} style={{ marginTop: 12 }}>
                {error}
              </p>
            )}
          </div>
        </div>
        <div className={styles.footer}>
          <button
            type="button"
            className={ui.buttonSecondary}
            onClick={() => dialog.current?.close()}
            disabled={pending}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={danger ? styles.dangerButton : ui.button}
            onClick={run}
            disabled={pending}
          >
            {pending ? "Aguarde…" : confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
