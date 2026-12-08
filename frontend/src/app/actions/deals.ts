"use server";

import { refresh } from "next/cache";
import { authedFetch } from "@/lib/auth";
import type { DealDetail } from "@/lib/types";
import { runApi } from "./run";

export type DealResult = { ok: true; deal: DealDetail } | { ok: false; error: string };

async function call(path: string, body?: unknown): Promise<DealResult> {
  const result = await runApi(() =>
    authedFetch<DealDetail>(path, body === undefined ? {} : {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, deal: result.data };
}

const base = (id: string) => `/api/v1/deals/${encodeURIComponent(id)}`;

export async function getDeal(id: string): Promise<DealResult> {
  return call(base(id));
}

export async function moveDeal(id: string, stageId: string, note?: string): Promise<DealResult> {
  const r = await call(`${base(id)}/move`, { stage_id: stageId, note: note || null });
  refresh();
  return r;
}

export async function assignDeal(id: string, assigneeId: string | null): Promise<DealResult> {
  const r = await call(`${base(id)}/assign`, { assignee_id: assigneeId });
  refresh();
  return r;
}

export async function addDealNote(id: string, text: string): Promise<DealResult> {
  return call(`${base(id)}/notes`, { text });
}
