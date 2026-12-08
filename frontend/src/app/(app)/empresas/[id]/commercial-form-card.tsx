"use client";

import { ClipboardList } from "lucide-react";
import { Fragment, useActionState } from "react";
import { FormStatus } from "@/components/form-status";
import { CardHeader, EmptyState, Req } from "@/components/page";
import ui from "@/components/ui.module.css";
import {
  type CommercialField,
  type CommercialValue,
  groupBySection,
  toFieldText,
} from "@/lib/commercial-form";
import type { FormState } from "@/lib/types";

interface Props {
  fields: CommercialField[];
  saved: Record<string, CommercialValue>;
  updatedAt: string | null;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}

/** Ficha comercial da empresa: campos vindos de lib/commercial-form.ts. */
export function CommercialFormCard({ fields, saved, updatedAt, action }: Props) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const header = (
    <CardHeader
      icon={ClipboardList}
      title="Ficha comercial"
      description={
        updatedAt
          ? `Última atualização: ${new Date(updatedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
          : "Formulário usado pela equipe comercial para qualificar a empresa."
      }
    />
  );

  if (fields.length === 0) {
    return (
      <section className={ui.card} id="ficha-comercial">
        {header}
        <EmptyState icon={ClipboardList} title="Formulário em definição">
          Este espaço vai receber o formulário que o comercial usa hoje para cadastrar as
          empresas. Assim que o modelo for definido, os campos aparecem aqui.
        </EmptyState>
      </section>
    );
  }

  // Depois de salvar, o React limpa o formulário: repreenche com o que foi enviado.
  const text = (name: string) =>
    state.values ? (state.values[name] ?? "") : toFieldText(saved[name]);
  // Remonta os campos a cada envio para que `defaultValue` volte a valer.
  const version = state.values ? JSON.stringify(state.values).length : 0;

  return (
    <section className={ui.card} id="ficha-comercial">
      {header}
      <form action={formAction} key={version}>
        <div className={ui.formGrid}>
          {groupBySection(fields).map((group, gi) => (
            <Fragment key={gi}>
              {group.section && <p className={ui.formSection}>{group.section}</p>}
              {group.fields.map((f) => (
                <Field key={f.name} field={f} value={text(f.name)} />
              ))}
            </Fragment>
          ))}
        </div>
        <div className={ui.actions}>
          <button type="submit" className={ui.button} disabled={pending}>
            {pending ? "Salvando…" : "Salvar ficha"}
          </button>
          {!pending && <FormStatus state={state} />}
        </div>
      </form>
    </section>
  );
}

function Field({ field: f, value }: { field: CommercialField; value: string }) {
  const label = (
    <span>
      {f.label} {f.required && <Req />}
    </span>
  );
  const hint = f.hint && <span className={ui.hint}>{f.hint}</span>;

  if (f.type === "checkbox") {
    return (
      <label className={ui.field} style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input type="checkbox" name={f.name} defaultChecked={value === "on"} />
        {label}
        {hint}
      </label>
    );
  }
  return (
    <label className={`${ui.field} ${f.type === "textarea" ? ui.spanAll : ""}`}>
      {label}
      {f.type === "textarea" ? (
        <textarea
          name={f.name}
          className={ui.input}
          rows={4}
          defaultValue={value}
          required={f.required}
        />
      ) : f.type === "select" ? (
        <select name={f.name} className={ui.input} defaultValue={value} required={f.required}>
          <option value="">Selecione…</option>
          {f.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={f.name}
          className={ui.input}
          type={f.type === "phone" ? "tel" : f.type === "number" ? "text" : f.type}
          inputMode={f.type === "number" ? "decimal" : undefined}
          defaultValue={value}
          required={f.required}
        />
      )}
      {hint}
    </label>
  );
}
