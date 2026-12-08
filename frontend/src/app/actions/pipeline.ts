"use server";

import { refresh } from "next/cache";
import { authedFetch } from "@/lib/auth";
import type { Pipeline } from "@/lib/types";
import { runApi } from "./run";

export type StageResult = { ok: true } | { ok: false; error: string };

async function send(path: string, method: string, body?: unknown): Promise<StageResult> {
  const r = await runApi(() =>
    authedFetch<Pipeline>(path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
  if (!r.ok) return { ok: false, error: r.error };
  refresh();
  return { ok: true };
}

export async function createStage(
  pipelineId: string,
  data: { name: string; color: string; category: string },
): Promise<StageResult> {
  return send(`/api/v1/pipelines/${encodeURIComponent(pipelineId)}/stages`, "POST", data);
}

export async function updateStage(
  stageId: string,
  data: { name?: string; color?: string; category?: string; is_entry?: boolean },
): Promise<StageResult> {
  return send(`/api/v1/stages/${encodeURIComponent(stageId)}`, "PATCH", data);
}

export async function reorderStages(pipelineId: string, stageIds: string[]): Promise<StageResult> {
  return send(`/api/v1/pipelines/${encodeURIComponent(pipelineId)}/stages/order`, "PUT", {
    stage_ids: stageIds,
  });
}

export async function deleteStage(stageId: string): Promise<StageResult> {
  return send(`/api/v1/stages/${encodeURIComponent(stageId)}`, "DELETE");
}
