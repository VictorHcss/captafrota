"use client";

import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useEffect, useState } from "react";
import styles from "./toaster.module.css";

/**
 * Notificações flutuantes ("toasts").
 *
 * Uso em qualquer componente cliente:
 *   import { toast } from "@/components/toaster";
 *   toast.success("Posto criado.");
 *
 * Um único <Toaster /> fica no layout raiz e escuta os avisos por um evento do navegador,
 * sem precisar de contexto/provider. As mensagens somem sozinhas (erros ficam mais tempo).
 */
type Kind = "success" | "error" | "info";
type Item = { id: number; kind: Kind; message: string };

const EVENT = "cf:toast";
let seq = 0;

function emit(kind: Kind, message: string) {
  if (typeof window === "undefined" || !message) return;
  window.dispatchEvent(new CustomEvent<Item>(EVENT, { detail: { id: ++seq, kind, message } }));
}

export const toast = {
  success: (message: string) => emit("success", message),
  error: (message: string) => emit("error", message),
  info: (message: string) => emit("info", message),
};

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info };

export function Toaster() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const item = (e as CustomEvent<Item>).detail;
      setItems((prev) => [...prev.slice(-3), item]);
      const ttl = item.kind === "error" ? 7000 : 4000;
      setTimeout(() => setItems((prev) => prev.filter((i) => i.id !== item.id)), ttl);
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  return (
    <div className={styles.region} aria-live="polite" aria-atomic="false">
      {items.map((item) => {
        const Icon = ICONS[item.kind];
        return (
          <div
            key={item.id}
            className={`${styles.toast} ${styles[item.kind]}`}
            role={item.kind === "error" ? "alert" : "status"}
          >
            <Icon size={18} aria-hidden />
            <span>{item.message}</span>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
