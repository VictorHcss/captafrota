"use client";

import { Building2, CircleCheck, History, Loader2, Send } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { checkCnpj, createLead } from "@/app/actions/leads";
import { FilePicker } from "@/components/file-picker";
import { FormStatus } from "@/components/form-status";
import { Req } from "@/components/page";
import ui from "@/components/ui.module.css";
import { formatCnpj, isValidCnpj, normalizeCnpj } from "@/lib/cnpj";
import { INTEREST_LABEL, QUALIFICATION_LABEL } from "@/lib/leads";
import { roleLabel } from "@/lib/roles";
import type { CnpjCheck, FormState, Station } from "@/lib/types";
import styles from "./lead-form.module.css";

type VersionedState = FormState & { version?: number };

export interface LeadFormOrigin {
  /** Perfis de posto: o próprio posto (fixo). Admin/comercial: lista para escolher. */
  station: Station | null;
  stations: Station[] | null;
  /** Quem está registrando (responsável padrão). */
  me: { id: string; full_name: string };
  /** Supervisores do posto: equipe para escolher o funcionário responsável. */
  team: { id: string; full_name: string; role: string }[] | null;
}

export function LeadForm({ origin }: { origin: LeadFormOrigin }) {
  // A versão muda a cada envio: remonta o seletor de arquivos, que o React limpa após a action.
  const [state, action, pending] = useActionState<VersionedState, FormData>(
    async (prev, fd) => ({ ...(await createLead(prev, fd)), version: (prev.version ?? 0) + 1 }),
    {},
  );
  const v = state.values ?? {};

  return (
    <form action={action}>
      <div className={ui.formGrid}>
        <p className={ui.formSection}>Identificação do cliente</p>
        <div className={ui.spanAll}>
          <Choices
            legend="Tipo de indicação"
            name="qualification"
            required
            value={v.qualification}
            options={Object.entries(QUALIFICATION_LABEL)}
          />
        </div>
        <CnpjWithCheck key={`cnpj-${state.version}`} defaultValue={v.cnpj ?? ""} />
        <label className={`${ui.field} ${ui.span2}`}>
          <span>
            Razão social <Req />
          </span>
          <input
            name="legal_name"
            className={ui.input}
            required
            minLength={2}
            placeholder="Como consta no cartão CNPJ"
            defaultValue={v.legal_name}
          />
        </label>
        <label className={ui.field}>
          <span>Nome fantasia</span>
          <input name="trade_name" className={ui.input} defaultValue={v.trade_name} />
        </label>
        <label className={`${ui.field} ${ui.span2}`}>
          <span>Nome do responsável pela frota</span>
          <input name="contact_name" className={ui.input} defaultValue={v.contact_name} />
        </label>

        <p className={ui.formSection}>Contato</p>
        <label className={ui.field}>
          <span>Telefone principal</span>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            className={ui.input}
            placeholder="(00) 00000-0000"
            defaultValue={v.phone}
          />
        </label>
        <label className={ui.field}>
          <span>Telefone secundário</span>
          <input
            name="secondary_phone"
            type="tel"
            inputMode="tel"
            className={ui.input}
            placeholder="(00) 0000-0000"
            defaultValue={v.secondary_phone}
          />
        </label>

        <p className={ui.formSection}>Qualificação comercial</p>
        <div className={ui.span2}>
          <Choices
            legend="Cliente passa frequentemente pela rodovia?"
            name="frequent_highway"
            value={v.frequent_highway}
            options={[
              ["sim", "Sim"],
              ["nao", "Não"],
            ]}
          />
        </div>
        <div>
          <Choices
            legend="Grau de interesse"
            name="interest_level"
            value={v.interest_level}
            options={Object.entries(INTEREST_LABEL)}
          />
        </div>
        <label className={`${ui.field} ${ui.spanAll}`}>
          <span>Observações sobre o cliente</span>
          <textarea
            name="notes"
            className={ui.input}
            placeholder="Ex.: frota de 12 caminhões, abastece toda semana, falar com o João à tarde"
            defaultValue={v.notes}
          />
        </label>

        <p className={ui.formSection}>Origem da indicação</p>
        <OriginFields origin={origin} values={v} />

        <p className={ui.formSection}>Documentação</p>
        <p className={`${ui.hint} ${ui.spanAll}`} style={{ margin: "-6px 0 0" }}>
          Pode registrar sem os documentos: o que faltar fica marcado como pendência na
          indicação e dá para anexar depois.
        </p>
        <div>
          <FilePicker
            key={`contrato-${state.version}`}
            name="doc_contrato_social"
            title="Contrato social"
            hint="Ou a última alteração contratual. PDF ou foto."
            max={1}
          />
        </div>
        <div className={ui.span2}>
          <FilePicker
            key={`crlv-${state.version}`}
            name="doc_crlv"
            title="CRLV do cavalo (2 cópias)"
            hint="Em nome da empresa. PDF ou foto."
            max={2}
          />
        </div>

        <p className={ui.formSection}>Encaminhamento</p>
        <div className={`${styles.routing} ${ui.spanAll}`}>
          <Send size={16} aria-hidden />
          <span>
            A indicação entra na <strong>caixa de entrada do comercial</strong> com o status{" "}
            <strong>Novas captações</strong>. O <strong>vendedor responsável</strong> e as
            próximas etapas são definidos pela equipe comercial; você acompanha o andamento
            aqui no sistema.
          </span>
        </div>
      </div>

      {state.error && state.values && !pending && (
        <p className={ui.hint} style={{ marginTop: 12 }}>
          Se havia arquivos anexados, selecione-os novamente.
        </p>
      )}
      <div className={ui.actions}>
        <button type="submit" className={ui.button} disabled={pending}>
          {pending ? (
            <>
              <Loader2 size={17} className="spin" aria-hidden /> Enviando…
            </>
          ) : (
            "Registrar indicação"
          )}
        </button>
        {!pending && <FormStatus state={state} />}
      </div>
    </form>
  );
}

function OriginFields({
  origin,
  values,
}: {
  origin: LeadFormOrigin;
  values: Record<string, string>;
}) {
  const { station, stations, me, team } = origin;
  return (
    <>
      <div className={ui.field}>
        {stations ? (
          <label className={ui.field}>
            <span>
              Posto de origem <Req />
            </span>
            <select
              name="station_id"
              className={ui.input}
              required
              defaultValue={values.station_id ?? ""}
            >
              <option value="" disabled>
                Selecione o posto…
              </option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <span>Posto de origem</span>
            <span className={styles.fixed}>
              {station ? `${station.code} — ${station.name}` : "Seu posto"}
            </span>
          </>
        )}
      </div>
      <div className={`${ui.field} ${ui.span2}`}>
        {team && team.length > 1 ? (
          <label className={ui.field}>
            <span>Funcionário responsável pela indicação</span>
            <select
              name="referred_by_id"
              className={ui.input}
              defaultValue={values.referred_by_id ?? me.id}
            >
              {team.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                  {p.id === me.id ? " (você)" : ` — ${roleLabel(p.role)}`}
                </option>
              ))}
            </select>
            <span className={ui.hint}>
              Quem trouxe o cliente. Conta nos rankings do posto.
            </span>
          </label>
        ) : (
          <>
            <span>Funcionário responsável pela indicação</span>
            <span className={styles.fixed}>{me.full_name} (você)</span>
          </>
        )}
      </div>
    </>
  );
}

function Choices({
  legend,
  name,
  options,
  value,
  required,
}: {
  legend: string;
  name: string;
  options: [string, string][];
  value?: string;
  required?: boolean;
}) {
  return (
    <fieldset className={styles.choices}>
      <legend>
        {legend} {required && <Req />}
      </legend>
      {options.map(([key, label]) => (
        <label key={key} className={styles.choice}>
          <input
            type="radio"
            name={name}
            value={key}
            defaultChecked={value === key}
            required={required}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function CnpjWithCheck({ defaultValue }: { defaultValue: string }) {
  const [value, setValue] = useState(defaultValue);
  const [check, setCheck] = useState<CnpjCheck | null>(null);
  const [checking, startCheck] = useTransition();

  const normalized = normalizeCnpj(value);
  const complete = normalized.length >= 14;
  const valid = complete && isValidCnpj(value);
  const current = check && check.cnpj === normalized ? check : null;

  function onChange(next: string) {
    setValue(next.toUpperCase());
    const n = normalizeCnpj(next);
    if (n.length >= 14 && isValidCnpj(n)) {
      startCheck(async () => setCheck(await checkCnpj(n)));
    }
  }

  return (
    <div className={ui.field}>
      <label className={ui.field}>
        <span>
          CNPJ <Req />
        </span>
        <input
          name="cnpj"
          className={`${ui.input} ${ui.mono}`}
          required
          autoComplete="off"
          inputMode="text"
          placeholder="00.000.000/0000-00"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => valid && setValue(formatCnpj(value))}
          aria-invalid={(complete && !valid) || undefined}
          aria-describedby="cnpj-status"
        />
      </label>
      <span id="cnpj-status" aria-live="polite">
        {complete && !valid && (
          <span className={ui.fieldError}>CNPJ inválido. Confira os dígitos.</span>
        )}
        {valid && checking && <span className={ui.hint}>Verificando cadastro…</span>}
        {valid && !checking && current?.exists && (
          <span className={ui.badgeInfo}>
            <History size={12} aria-hidden /> Empresa já cadastrada — será registrada no histórico
          </span>
        )}
        {valid && !checking && current && !current.exists && (
          <span className={ui.badge}>
            <Building2 size={12} aria-hidden /> Empresa nova — irá para o comercial
          </span>
        )}
        {valid && !checking && !current && (
          <span className={ui.hint} style={{ color: "var(--ok-fg)" }}>
            <CircleCheck size={12} aria-hidden /> CNPJ válido
          </span>
        )}
      </span>
    </div>
  );
}
