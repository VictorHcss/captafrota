"use client";

import { useActionState } from "react";
import { addLeadDocuments } from "@/app/actions/leads";
import { FilePicker } from "@/components/file-picker";
import { FormStatus } from "@/components/form-status";
import ui from "@/components/ui.module.css";
import { DOC_CATEGORY_LABEL } from "@/lib/leads";
import type { FormState, LeadDocumentCategory } from "@/lib/types";

type VersionedState = FormState & { version?: number };

export function UploadMore({
  leadId,
  suggested = "outro",
}: {
  leadId: string;
  /** Categoria pré-selecionada (a primeira que ainda falta). */
  suggested?: LeadDocumentCategory;
}) {
  const [state, action, pending] = useActionState<VersionedState, FormData>(
    async (prev, fd) => ({
      ...(await addLeadDocuments(leadId, prev, fd)),
      version: (prev.version ?? 0) + 1,
    }),
    {},
  );

  return (
    <form action={action}>
      <label className={ui.field} style={{ marginBottom: 12, maxWidth: 320 }}>
        <span>Tipo do documento</span>
        <select name="category" className={ui.input} defaultValue={suggested}>
          {Object.entries(DOC_CATEGORY_LABEL).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <FilePicker key={state.version} />
      <div className={ui.actions} style={{ marginTop: 12 }}>
        <button type="submit" className={ui.buttonSecondary} disabled={pending}>
          {pending ? "Enviando…" : "Enviar documentos"}
        </button>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}
