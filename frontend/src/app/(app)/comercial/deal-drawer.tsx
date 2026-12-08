"use client";

import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CircleAlert,
  Download,
  ExternalLink,
  FileText,
  Fuel,
  History,
  ImageIcon,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Route,
  Thermometer,
  User,
  UserCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState, useTransition } from "react";
import {
  addDealNote,
  assignDeal,
  type DealResult,
  getDeal,
  moveDeal,
} from "@/app/actions/deals";
import ui from "@/components/ui.module.css";
import {
  DOC_CATEGORY_LABEL,
  INTEREST_LABEL,
  QUALIFICATION_LABEL,
  describeMissing,
  formatBytes,
} from "@/lib/leads";
import type { Role } from "@/lib/roles";
import { formatDateTime, timeAgo } from "@/lib/time";
import type { Assignable, DealDetail, DealEvent, Stage } from "@/lib/types";
import styles from "./kanban.module.css";

const CATEGORY_LABEL = { aberta: "Em andamento", ganha: "Ganha", perdida: "Perdida" } as const;

export function DealDrawer({
  dealId,
  stages,
  assignable,
  currentUser,
  onClose,
}: {
  dealId: string;
  stages: Stage[];
  assignable: Assignable[];
  currentUser: { id: string; role: Role };
  onClose: () => void;
}) {
  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let alive = true;
    getDeal(dealId).then((r) => {
      if (!alive) return;
      if (r.ok) setDeal(r.deal);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [dealId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function run(action: () => Promise<DealResult>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const r = await action();
      if (r.ok) {
        setDeal(r.deal);
        after?.();
      } else setError(r.error);
    });
  }

  return (
    <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className={styles.drawer} role="dialog" aria-modal="true" aria-label="Detalhes do card">
        <button type="button" className={styles.close} onClick={onClose} aria-label="Fechar">
          <X size={20} />
        </button>

        {!deal ? (
          <div className={styles.drawerLoading}>
            {error ? (
              <p className={ui.alert}>{error}</p>
            ) : (
              <>
                <Loader2 size={22} className="spin" aria-hidden /> Carregando…
              </>
            )}
          </div>
        ) : (
          <DealContent
            deal={deal}
            stages={stages}
            assignable={assignable}
            currentUser={currentUser}
            pending={pending}
            error={error}
            onMove={(stageId, note, done) => run(() => moveDeal(deal.id, stageId, note), done)}
            onAssign={(id) => run(() => assignDeal(deal.id, id))}
            onNote={(text, done) => run(() => addDealNote(deal.id, text), done)}
          />
        )}
      </aside>
    </div>
  );
}

function DealContent({
  deal,
  stages,
  assignable,
  currentUser,
  pending,
  error,
  onMove,
  onAssign,
  onNote,
}: {
  deal: DealDetail;
  stages: Stage[];
  assignable: Assignable[];
  currentUser: { id: string; role: Role };
  pending: boolean;
  error: string | null;
  onMove: (stageId: string, note: string, done: () => void) => void;
  onAssign: (id: string | null) => void;
  onNote: (text: string, done: () => void) => void;
}) {
  const [target, setTarget] = useState("");
  const [moveNote, setMoveNote] = useState("");
  const [note, setNote] = useState("");
  const c = deal.company;
  const lead = deal.lead;
  const isSeller = currentUser.role === "vendedor";
  const mine = deal.assignee?.id === currentUser.id;
  const address = [
    [c.street, c.number].filter(Boolean).join(", "),
    c.complement,
    c.district,
    [c.city, c.state].filter(Boolean).join(" / "),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <header className={styles.drawerHeader}>
        <span className={styles.stagePill} style={{ "--c": deal.stage.color } as React.CSSProperties}>
          {deal.stage.name}
        </span>
        <h2>{c.trade_name ?? c.legal_name}</h2>
        {c.trade_name && <p className={ui.muted}>{c.legal_name}</p>}
        <p className={ui.mono}>{c.cnpj_formatted}</p>
        {lead.outcome === "empresa_existente" && (
          <p className={styles.notice}>
            <History size={15} aria-hidden />
            Empresa já estava no cadastro quando a captação chegou
            {deal.company_leads_count > 1 && ` · ${deal.company_leads_count} captações no total`}.
          </p>
        )}
      </header>

      {error && (
        <p className={ui.alert} role="alert" style={{ margin: "0 0 12px" }}>
          {error}
        </p>
      )}

      {/* ---------- Ações ---------- */}
      <section className={styles.panel}>
        <form
          className={styles.moveForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (target) onMove(target, moveNote, () => {
              setTarget("");
              setMoveNote("");
            });
          }}
        >
          <label className={ui.field}>
            <span>Mover para</span>
            <select
              className={ui.input}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              disabled={pending}
            >
              <option value="">Escolha a etapa…</option>
              {(["aberta", "ganha", "perdida"] as const).map((cat) => (
                <optgroup key={cat} label={CATEGORY_LABEL[cat]}>
                  {stages
                    .filter((s) => s.category === cat && s.id !== deal.stage.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          {target && (
            <>
              <label className={ui.field}>
                <span>Motivo / observação (opcional)</span>
                <input
                  className={ui.input}
                  value={moveNote}
                  onChange={(e) => setMoveNote(e.target.value)}
                  placeholder="Ex.: já é cliente desde 2024"
                  maxLength={2000}
                />
              </label>
              <button type="submit" className={ui.button} disabled={pending}>
                Mover <ArrowRight size={16} aria-hidden />
              </button>
            </>
          )}
        </form>

        <div className={styles.assignRow}>
          <span className={styles.assignLabel}>
            <UserCheck size={16} aria-hidden /> Responsável
          </span>
          {isSeller ? (
            <span className={styles.assignValue}>
              {deal.assignee?.full_name ?? <span className={ui.muted}>Ninguém</span>}
              {!deal.assignee && (
                <button
                  type="button"
                  className={ui.linkButton}
                  disabled={pending}
                  onClick={() => onAssign(currentUser.id)}
                >
                  Assumir
                </button>
              )}
              {mine && (
                <button
                  type="button"
                  className={ui.linkButton}
                  disabled={pending}
                  onClick={() => onAssign(null)}
                >
                  Liberar
                </button>
              )}
            </span>
          ) : (
            <select
              className={ui.input}
              style={{ maxWidth: 220 }}
              value={deal.assignee?.id ?? ""}
              disabled={pending}
              onChange={(e) => onAssign(e.target.value || null)}
              aria-label="Responsável"
            >
              <option value="">Sem responsável</option>
              {assignable.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {/* ---------- Empresa ---------- */}
      <Section icon={Building2} title="Empresa">
        <Info icon={User} label="Contato" value={c.contact_name ?? lead.contact_name} />
        <Info icon={Phone} label="Telefone" value={c.phone ?? lead.phone} />
        {lead.secondary_phone && (
          <Info icon={Phone} label="Telefone secundário" value={lead.secondary_phone} />
        )}
        <Info icon={Mail} label="E-mail" value={c.email ?? lead.email} />
        <Info icon={MapPin} label="Endereço" value={address || null} />
        <Link href={`/empresas/${c.id}`} className={ui.linkButton} style={{ marginTop: 4 }}>
          Abrir ficha completa <ExternalLink size={14} aria-hidden />
        </Link>
      </Section>

      {/* ---------- Captação ---------- */}
      <Section icon={Fuel} title="Captação">
        <Info
          icon={Fuel}
          label="Posto"
          value={`${lead.station.code} — ${lead.station.name}`}
        />
        <Info
          icon={BadgeCheck}
          label="Tipo de indicação"
          value={lead.qualification && QUALIFICATION_LABEL[lead.qualification]}
        />
        <Info
          icon={Thermometer}
          label="Grau de interesse"
          value={lead.interest_level && INTEREST_LABEL[lead.interest_level]}
        />
        <Info
          icon={Route}
          label="Passa pela rodovia?"
          value={lead.frequent_highway === null ? null : lead.frequent_highway ? "Sim" : "Não"}
        />
        <Info
          icon={User}
          label="Indicado por"
          value={(lead.referred_by ?? lead.created_by).full_name}
        />
        {lead.referred_by && lead.referred_by.id !== lead.created_by.id && (
          <Info icon={User} label="Registrado por" value={lead.created_by.full_name} />
        )}
        <Info
          icon={History}
          label="Data e hora"
          value={`${formatDateTime(lead.created_at)} (${timeAgo(lead.created_at)})`}
        />
        {(lead.legal_name !== c.legal_name || lead.trade_name !== c.trade_name) && (
          <Info
            icon={Building2}
            label="Nome informado no posto"
            value={lead.trade_name ? `${lead.trade_name} (${lead.legal_name})` : lead.legal_name}
          />
        )}
        {lead.notes && <blockquote className={styles.quote}>{lead.notes}</blockquote>}
        {describeMissing(lead.missing_documents) && (
          <p className={styles.flag} style={{ margin: "4px 0" }}>
            <CircleAlert size={12} aria-hidden /> Falta{" "}
            {describeMissing(lead.missing_documents)}
          </p>
        )}
        {lead.documents.length > 0 && (
          <ul className={styles.docList}>
            {lead.documents.map((d) => (
              <li key={d.id}>
                <a href={`/captacoes/${lead.id}/documentos/${d.id}`} download>
                  {d.content_type.startsWith("image/") ? (
                    <ImageIcon size={16} aria-hidden />
                  ) : (
                    <FileText size={16} aria-hidden />
                  )}
                  <span>
                    {d.category !== "outro" && `${DOC_CATEGORY_LABEL[d.category]} · `}
                    {d.original_name}
                  </span>
                  <small>{formatBytes(d.size_bytes)}</small>
                  <Download size={14} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
        <Link href={`/captacoes/${lead.id}`} className={ui.linkButton}>
          Ver captação <ExternalLink size={14} aria-hidden />
        </Link>
      </Section>

      {/* ---------- Histórico ---------- */}
      <Section icon={MessageSquare} title="Observações e histórico">
        <form
          className={styles.noteForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (note.trim()) onNote(note, () => setNote(""));
          }}
        >
          <textarea
            className={ui.input}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Registre um contato, combinado ou pendência…"
            rows={3}
            maxLength={5000}
          />
          <button type="submit" className={ui.buttonSecondary} disabled={pending || !note.trim()}>
            Adicionar observação
          </button>
        </form>
        <ol className={styles.timeline}>
          {deal.events.map((e) => (
            <EventItem key={e.id} event={e} />
          ))}
        </ol>
      </Section>
    </>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Building2;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.panel}>
      <h3 className={styles.panelTitle}>
        <Icon size={16} aria-hidden /> {title}
      </h3>
      {children}
    </section>
  );
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className={styles.info}>
      <Icon size={15} aria-hidden />
      <span className={styles.infoLabel}>{label}</span>
      <span className={styles.infoValue}>{value || <span className={ui.muted}>—</span>}</span>
    </div>
  );
}

function EventItem({ event: e }: { event: DealEvent }) {
  const who = e.actor?.full_name ?? "Sistema";
  let text: ReactNode;
  switch (e.type) {
    case "criado":
      text = (
        <>
          Captação recebida em <b>{e.to_stage}</b>
        </>
      );
      break;
    case "movido":
      text = (
        <>
          <b>{who}</b> moveu de {e.from_stage} para <b>{e.to_stage}</b>
        </>
      );
      break;
    case "atribuido":
      text = e.assignee_name ? (
        <>
          <b>{who}</b> definiu <b>{e.assignee_name}</b> como responsável
        </>
      ) : (
        <>
          <b>{who}</b> removeu o responsável
        </>
      );
      break;
    case "observacao":
      text = (
        <>
          <b>{who}</b> comentou
        </>
      );
      break;
  }
  return (
    <li className={e.type === "observacao" ? styles.eventNote : undefined}>
      <p>{text}</p>
      {e.note && <p className={styles.eventText}>{e.note}</p>}
      <time dateTime={e.created_at} title={formatDateTime(e.created_at)}>
        {timeAgo(e.created_at)}
      </time>
    </li>
  );
}
