"use client";

import { Clock, History, Paperclip } from "lucide-react";
import { useCallback, useEffect, useOptimistic, useState, useTransition } from "react";
import { moveDeal } from "@/app/actions/deals";
import { INTEREST_LABEL, QUALIFICATION_LABEL } from "@/lib/leads";
import { initials } from "@/lib/nav";
import type { Role } from "@/lib/roles";
import { timeAgo } from "@/lib/time";
import type { Assignable, Board, DealCard } from "@/lib/types";
import { DealDrawer } from "./deal-drawer";
import styles from "./kanban.module.css";

type Move = { dealId: string; toStageId: string };

function applyMove(board: Board, { dealId, toStageId }: Move): Board {
  let moving: DealCard | undefined;
  const columns = board.columns.map((col) => {
    const card = col.cards.find((c) => c.id === dealId);
    if (!card) return col;
    moving = card;
    return { ...col, total: col.total - 1, cards: col.cards.filter((c) => c.id !== dealId) };
  });
  if (!moving) return board;
  const moved = { ...moving, stage_id: toStageId, stage_entered_at: new Date().toISOString() };
  return {
    ...board,
    columns: columns.map((col) =>
      col.stage.id === toStageId
        ? { ...col, total: col.total + 1, cards: [moved, ...col.cards] }
        : col,
    ),
  };
}

export function KanbanBoard({
  board,
  assignable,
  currentUser,
  initialCardId,
}: {
  board: Board;
  assignable: Assignable[];
  currentUser: { id: string; role: Role };
  initialCardId: string | null;
}) {
  const [optimistic, addMove] = useOptimistic(board, applyMove);
  const [, startTransition] = useTransition();
  const [dragging, setDragging] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(initialCardId);
  const [error, setError] = useState<string | null>(null);

  // Mantém o card aberto no endereço (permite compartilhar o link).
  const openCard = useCallback((id: string | null) => {
    setOpenId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("card", id);
    else url.searchParams.delete("card");
    window.history.replaceState(null, "", url);
  }, []);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  function drop(stageId: string, dealId: string) {
    setDragging(null);
    setOverStage(null);
    const from = optimistic.columns.find((c) => c.cards.some((d) => d.id === dealId));
    if (!from || from.stage.id === stageId) return;
    startTransition(async () => {
      addMove({ dealId, toStageId: stageId });
      const r = await moveDeal(dealId, stageId);
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <>
      {error && (
        <div className={styles.toast} role="alert">
          {error}
        </div>
      )}
      <div className={styles.board}>
        {optimistic.columns.map((col) => (
          <section
            key={col.stage.id}
            className={`${styles.column} ${overStage === col.stage.id ? styles.columnOver : ""}`}
            aria-label={`${col.stage.name}: ${col.total} cards`}
            onDragOver={(e) => {
              if (!dragging) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (overStage !== col.stage.id) setOverStage(col.stage.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverStage(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("text/plain");
              if (id) drop(col.stage.id, id);
            }}
          >
            <header className={styles.columnHeader}>
              <span className={styles.dot} style={{ background: col.stage.color }} />
              <h2>{col.stage.name}</h2>
              <span className={styles.count}>{col.total}</span>
            </header>
            <div
              className={styles.columnBar}
              style={{ background: col.stage.color }}
              aria-hidden
            />
            <div className={styles.cards}>
              {col.cards.map((card) => (
                <Card
                  key={card.id}
                  card={card}
                  dragging={dragging === card.id}
                  onOpen={() => openCard(card.id)}
                  onDragStart={() => setDragging(card.id)}
                  onDragEnd={() => {
                    setDragging(null);
                    setOverStage(null);
                  }}
                />
              ))}
              {col.cards.length === 0 && <p className={styles.emptyCol}>Nenhum card</p>}
              {col.total > col.cards.length && (
                <p className={styles.emptyCol}>
                  + {col.total - col.cards.length} mais antigos (use a busca)
                </p>
              )}
            </div>
          </section>
        ))}
      </div>

      {openId && (
        <DealDrawer
          key={openId}
          dealId={openId}
          stages={optimistic.columns.map((c) => c.stage)}
          assignable={assignable}
          currentUser={currentUser}
          onClose={() => openCard(null)}
        />
      )}
    </>
  );
}

function Card({
  card,
  dragging,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  card: DealCard;
  dragging: boolean;
  onOpen: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const name = card.company.trade_name ?? card.company.legal_name;
  const referrer = card.lead.referred_by ?? card.lead.created_by;
  return (
    <article
      className={`${styles.card} ${dragging ? styles.cardDragging : ""}`}
      draggable
      tabIndex={0}
      role="button"
      aria-label={`Abrir ${name}`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", card.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
    >
      <div className={styles.cardTop}>
        <strong className={styles.cardTitle}>{name}</strong>
        {card.assignee ? (
          <span className={styles.avatar} title={`Responsável: ${card.assignee.full_name}`}>
            {initials(card.assignee.full_name)}
          </span>
        ) : (
          <span className={styles.avatarEmpty} title="Sem responsável" />
        )}
      </div>
      <span className={styles.cnpj}>{card.company.cnpj_formatted}</span>
      {card.lead.outcome === "empresa_existente" && (
        <span className={styles.flag}>
          <History size={12} aria-hidden /> Empresa já cadastrada
        </span>
      )}
      {(card.lead.qualification || card.lead.interest_level) && (
        <span className={styles.tags}>
          {card.lead.qualification && (
            <span
              className={
                card.lead.qualification === "qualificada" ? styles.tagStrong : styles.tag
              }
            >
              {QUALIFICATION_LABEL[card.lead.qualification]}
            </span>
          )}
          {card.lead.interest_level && (
            <span className={card.lead.interest_level === "alto" ? styles.tagHot : styles.tag}>
              Interesse {INTEREST_LABEL[card.lead.interest_level].toLowerCase()}
            </span>
          )}
        </span>
      )}
      <div className={styles.cardMeta}>
        <span className={styles.station} title={card.lead.station.name}>
          {card.lead.station.code}
        </span>
        <span title={`Indicado por ${referrer.full_name}`}>
          {referrer.full_name.split(" ")[0]}
        </span>
        {card.lead.documents_count > 0 && (
          <span title={`${card.lead.documents_count} documento(s)`}>
            <Paperclip size={12} aria-hidden /> {card.lead.documents_count}
          </span>
        )}
        <span className={styles.time} title="Na etapa desde">
          <Clock size={12} aria-hidden /> {timeAgo(card.stage_entered_at)}
        </span>
      </div>
    </article>
  );
}
