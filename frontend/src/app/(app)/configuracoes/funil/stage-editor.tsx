"use client";

import { ArrowDown, ArrowUp, CircleAlert, Inbox, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import {
  createStage,
  deleteStage,
  reorderStages,
  type StageResult,
  updateStage,
} from "@/app/actions/pipeline";
import { CardHeader } from "@/components/page";
import ui from "@/components/ui.module.css";
import type { Pipeline, Stage, StageCategory } from "@/lib/types";
import styles from "./stages.module.css";

const CATEGORIES: { value: StageCategory; label: string; hint: string }[] = [
  { value: "aberta", label: "Em andamento", hint: "O card ainda está sendo trabalhado." },
  { value: "ganha", label: "Ganha", hint: "Virou cliente (conta como conversão)." },
  { value: "perdida", label: "Perdida", hint: "Não seguiu: já tem cadastro, desistiu…" },
];

const PALETTE = ["#2563eb", "#0891b2", "#8b5cf6", "#f59e0b", "#16a34a", "#64748b", "#dc2626"];

export function StageEditor({ pipeline }: { pipeline: Pipeline }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const stages = pipeline.stages;

  function run(action: () => Promise<StageResult>, onOk?: () => void) {
    setError(null);
    startTransition(async () => {
      const r = await action();
      if (r.ok) onOk?.();
      else setError(r.error);
    });
  }

  function move(index: number, delta: -1 | 1) {
    const ids = stages.map((s) => s.id);
    const [item] = ids.splice(index, 1);
    ids.splice(index + delta, 0, item);
    run(() => reorderStages(pipeline.id, ids));
  }

  return (
    <div className={ui.twoCol}>
      <section className={ui.card}>
        <CardHeader
          icon={Inbox}
          title={pipeline.name}
          description="As alterações valem na hora para toda a equipe."
        />
        {error && (
          <p className={ui.alert} role="alert" style={{ marginBottom: 12 }}>
            <CircleAlert size={16} aria-hidden /> {error}
          </p>
        )}
        <ol className={styles.list} aria-busy={pending}>
          {stages.map((stage, i) => (
            <StageRow
              key={`${stage.id}-${stage.name}-${stage.color}-${stage.category}`}
              stage={stage}
              first={i === 0}
              last={i === stages.length - 1}
              pending={pending}
              onMove={(d) => move(i, d)}
              onSave={(data) => run(() => updateStage(stage.id, data))}
              onEntry={() => run(() => updateStage(stage.id, { is_entry: true }))}
              onDelete={() => {
                if (confirm(`Excluir a etapa "${stage.name}"?`)) run(() => deleteStage(stage.id));
              }}
            />
          ))}
        </ol>
      </section>

      <div>
        <section className={ui.card}>
          <CardHeader icon={Plus} title="Nova etapa" />
          <NewStage
            pending={pending}
            onCreate={(data, done) => run(() => createStage(pipeline.id, data), done)}
          />
        </section>
        <section className={ui.card}>
          <h2 style={{ margin: "0 0 10px", fontSize: "0.95rem" }}>Como funciona</h2>
          <ul className={styles.help}>
            <li>
              <b>Entrada</b>: etapa onde chegam as novas captações dos postos. Só uma por funil.
            </li>
            {CATEGORIES.map((c) => (
              <li key={c.value}>
                <b>{c.label}</b>: {c.hint}
              </li>
            ))}
            <li>Etapas com cards não podem ser excluídas: mova os cards antes.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

function StageRow({
  stage,
  first,
  last,
  pending,
  onMove,
  onSave,
  onEntry,
  onDelete,
}: {
  stage: Stage;
  first: boolean;
  last: boolean;
  pending: boolean;
  onMove: (delta: -1 | 1) => void;
  onSave: (data: { name: string; color: string; category: StageCategory }) => void;
  onEntry: () => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(stage.name);
  const [color, setColor] = useState(stage.color);
  const [category, setCategory] = useState(stage.category);
  const dirty = name !== stage.name || color !== stage.color || category !== stage.category;

  return (
    <li className={styles.row}>
      <div className={styles.order}>
        <button
          type="button"
          onClick={() => onMove(-1)}
          disabled={first || pending}
          aria-label={`Subir ${stage.name}`}
        >
          <ArrowUp size={15} />
        </button>
        <button
          type="button"
          onClick={() => onMove(1)}
          disabled={last || pending}
          aria-label={`Descer ${stage.name}`}
        >
          <ArrowDown size={15} />
        </button>
      </div>
      <input
        type="color"
        className={styles.color}
        value={color}
        onChange={(e) => setColor(e.target.value)}
        aria-label={`Cor de ${stage.name}`}
      />
      <input
        className={ui.input}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        aria-label="Nome da etapa"
      />
      <select
        className={ui.input}
        value={category}
        onChange={(e) => setCategory(e.target.value as StageCategory)}
        disabled={stage.is_entry}
        aria-label="Tipo da etapa"
        title={stage.is_entry ? "A etapa de entrada é sempre 'em andamento'" : undefined}
      >
        {CATEGORIES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      <div className={styles.rowActions}>
        {stage.is_entry ? (
          <span className={ui.badgeInfo}>Entrada</span>
        ) : (
          category === "aberta" &&
          !dirty && (
            <button
              type="button"
              className={ui.linkButton}
              onClick={onEntry}
              disabled={pending}
              title="Novas captações passam a entrar nesta etapa"
            >
              Tornar entrada
            </button>
          )
        )}
        {dirty && (
          <button
            type="button"
            className={ui.button}
            style={{ height: 34 }}
            disabled={pending || name.trim().length < 2}
            onClick={() => onSave({ name: name.trim(), color, category })}
          >
            Salvar
          </button>
        )}
        {!stage.is_entry && (
          <button
            type="button"
            className={ui.linkDanger}
            onClick={onDelete}
            disabled={pending}
            aria-label={`Excluir ${stage.name}`}
            title="Excluir etapa"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </li>
  );
}

function NewStage({
  pending,
  onCreate,
}: {
  pending: boolean;
  onCreate: (data: { name: string; color: string; category: string }, done: () => void) => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[0]);
  const [category, setCategory] = useState<StageCategory>("aberta");

  return (
    <form
      className={styles.newForm}
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim().length >= 2) {
          onCreate({ name: name.trim(), color, category }, () => setName(""));
        }
      }}
    >
      <label className={ui.field}>
        <span>Nome</span>
        <input
          className={ui.input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Crédito reprovado"
          maxLength={60}
          required
        />
      </label>
      <label className={ui.field}>
        <span>Tipo</span>
        <select
          className={ui.input}
          value={category}
          onChange={(e) => setCategory(e.target.value as StageCategory)}
        >
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <div className={ui.field}>
        <span>Cor</span>
        <div className={styles.palette}>
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              className={c === color ? styles.swatchActive : styles.swatch}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={`Cor ${c}`}
              aria-pressed={c === color}
            />
          ))}
          <input
            type="color"
            className={styles.color}
            value={color}
            onChange={(e) => setColor(e.target.value)}
            aria-label="Outra cor"
          />
        </div>
      </div>
      <button type="submit" className={ui.button} disabled={pending || name.trim().length < 2}>
        <Plus size={16} aria-hidden /> Adicionar etapa
      </button>
    </form>
  );
}
