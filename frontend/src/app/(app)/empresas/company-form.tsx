"use client";

import { CircleCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { FormStatus } from "@/components/form-status";
import { Req } from "@/components/page";
import ui from "@/components/ui.module.css";
import { formatCnpj, isValidCnpj, normalizeCnpj } from "@/lib/cnpj";
import type { Company, FormState } from "@/lib/types";
import { UFS } from "@/lib/ufs";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

export function CompanyForm({
  action,
  company,
  submitLabel,
}: {
  action: Action;
  company?: Company;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const v = state.values;
  const val = (key: keyof Company & string) =>
    v?.[key] ?? (company?.[key] as string | null | undefined) ?? "";

  return (
    <form action={formAction}>
      <div className={ui.formGrid}>
        <p className={ui.formSection}>Identificação</p>
        {company ? (
          <label className={ui.field}>
            <span>CNPJ</span>
            <input className={`${ui.input} ${ui.mono}`} value={company.cnpj_formatted} disabled />
            <span className={ui.hint}>O CNPJ identifica a empresa e não pode ser alterado.</span>
          </label>
        ) : (
          <CnpjField key={v?.cnpj} defaultValue={v?.cnpj ?? ""} />
        )}
        <label className={`${ui.field} ${ui.span2}`}>
          <span>
            Razão social <Req />
          </span>
          <input
            name="legal_name"
            className={ui.input}
            required
            minLength={2}
            defaultValue={val("legal_name")}
          />
        </label>
        <label className={ui.field}>
          <span>Nome fantasia</span>
          <input name="trade_name" className={ui.input} defaultValue={val("trade_name")} />
        </label>
        <label className={ui.field}>
          <span>Situação cadastral</span>
          <input
            name="registration_status"
            className={ui.input}
            placeholder="Ex.: ativa"
            defaultValue={val("registration_status")}
          />
        </label>

        <p className={ui.formSection}>Contato</p>
        <label className={ui.field}>
          <span>Nome do contato</span>
          <input name="contact_name" className={ui.input} defaultValue={val("contact_name")} />
        </label>
        <label className={ui.field}>
          <span>E-mail</span>
          <input name="email" type="email" className={ui.input} defaultValue={val("email")} />
        </label>
        <label className={ui.field}>
          <span>Telefone</span>
          <input
            name="phone"
            type="tel"
            className={ui.input}
            placeholder="(00) 00000-0000"
            defaultValue={val("phone")}
          />
        </label>

        <p className={ui.formSection}>Endereço</p>
        <label className={ui.field}>
          <span>CEP</span>
          <input
            name="zip_code"
            className={ui.input}
            inputMode="numeric"
            placeholder="00000-000"
            defaultValue={val("zip_code")}
          />
        </label>
        <label className={`${ui.field} ${ui.span2}`}>
          <span>Logradouro</span>
          <input name="street" className={ui.input} defaultValue={val("street")} />
        </label>
        <label className={ui.field}>
          <span>Número</span>
          <input name="number" className={ui.input} defaultValue={val("number")} />
        </label>
        <label className={ui.field}>
          <span>Complemento</span>
          <input name="complement" className={ui.input} defaultValue={val("complement")} />
        </label>
        <label className={ui.field}>
          <span>Bairro</span>
          <input name="district" className={ui.input} defaultValue={val("district")} />
        </label>
        <label className={ui.field}>
          <span>Cidade</span>
          <input name="city" className={ui.input} defaultValue={val("city")} />
        </label>
        <label className={ui.field}>
          <span>UF</span>
          <select name="state" className={ui.input} defaultValue={val("state")}>
            <option value="">—</option>
            {UFS.map((uf) => (
              <option key={uf}>{uf}</option>
            ))}
          </select>
        </label>

        <p className={ui.formSection}>Observações</p>
        <label className={`${ui.field} ${ui.spanAll}`}>
          <span className="sr-only">Observações</span>
          <textarea
            name="notes"
            className={ui.input}
            placeholder="Informações complementares sobre a empresa"
            defaultValue={val("notes")}
          />
        </label>
      </div>
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={pending}>
          {pending ? "Salvando…" : submitLabel}
        </button>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}

function CnpjField({ defaultValue }: { defaultValue: string }) {
  const [value, setValue] = useState(defaultValue);
  const complete = normalizeCnpj(value).length >= 14;
  const valid = complete && isValidCnpj(value);
  const invalid = complete && !valid;

  return (
    <label className={ui.field}>
      <span>
        CNPJ <Req />
      </span>
      <input
        name="cnpj"
        className={`${ui.input} ${ui.mono}`}
        required
        autoComplete="off"
        placeholder="00.000.000/0000-00"
        value={value}
        onChange={(e) => setValue(e.target.value.toUpperCase())}
        onBlur={() => valid && setValue(formatCnpj(value))}
        aria-invalid={invalid || undefined}
      />
      {invalid && <span className={ui.fieldError}>CNPJ inválido. Confira os dígitos.</span>}
      {valid && (
        <span className={ui.hint} style={{ color: "var(--ok-fg)", display: "flex", gap: 4 }}>
          <CircleCheck size={14} aria-hidden /> CNPJ válido
        </span>
      )}
    </label>
  );
}
