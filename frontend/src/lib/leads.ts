import type {
  InterestLevel,
  LeadDocumentCategory,
  LeadOutcome,
  LeadQualification,
  MissingDocuments,
} from "./types";

export const OUTCOME_LABEL: Record<LeadOutcome, string> = {
  nova_empresa: "Nova empresa",
  empresa_existente: "Já cadastrada",
};

export const OUTCOME_DESCRIPTION: Record<LeadOutcome, string> = {
  nova_empresa: "Empresa nova: cadastro criado e encaminhado para a área comercial.",
  empresa_existente: "Empresa já cadastrada: captação registrada no histórico da empresa.",
};

export const QUALIFICATION_LABEL: Record<LeadQualification, string> = {
  qualificada: "Qualificada",
  nao_qualificada: "Não qualificada",
};

export const INTEREST_LABEL: Record<InterestLevel, string> = {
  baixo: "Baixo",
  medio: "Médio",
  alto: "Alto",
};

export const DOC_CATEGORY_LABEL: Record<LeadDocumentCategory, string> = {
  contrato_social: "Contrato social",
  crlv: "CRLV do cavalo",
  outro: "Outro documento",
};

/** "contrato social e 2 CRLVs do cavalo" — o que ainda falta, em texto. */
export function describeMissing(missing: MissingDocuments | undefined): string | null {
  const parts: string[] = [];
  if (missing?.contrato_social) parts.push("contrato social");
  const crlv = missing?.crlv ?? 0;
  if (crlv) parts.push(crlv === 1 ? "1 CRLV do cavalo" : `${crlv} CRLVs do cavalo`);
  if (parts.length === 0) return null;
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`;
}

/** Regras de upload espelhadas do backend (app/core/files.py e config). */
export const MAX_FILE_MB = 10;
export const MAX_FILES = 5;
export const MAX_TOTAL_MB = 28;
export const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const ACCEPT_ATTR = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";

export function validateFiles(files: { name: string; size: number; type: string }[]): string | null {
  if (files.length > MAX_FILES) return `Envie no máximo ${MAX_FILES} arquivos por vez.`;
  for (const f of files) {
    if (f.size === 0) return `O arquivo "${f.name}" está vazio.`;
    if (f.size > MAX_FILE_MB * 1024 * 1024) return `"${f.name}" passa de ${MAX_FILE_MB} MB.`;
    if (f.type && !ACCEPTED_TYPES.includes(f.type)) {
      return `"${f.name}" não é PDF, JPG, PNG ou WEBP.`;
    }
  }
  const total = files.reduce((s, f) => s + f.size, 0);
  if (total > MAX_TOTAL_MB * 1024 * 1024) {
    return `Os arquivos somam mais de ${MAX_TOTAL_MB} MB. Envie em partes.`;
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
