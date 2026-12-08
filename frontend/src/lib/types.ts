import type { Role } from "./roles";

export type Station = {
  id: string;
  code: string;
  name: string;
  city: string | null;
  state: string | null;
  is_active: boolean;
};

export type User = {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  station_id: string | null;
  is_active: boolean;
};

export type Company = {
  id: string;
  cnpj: string;
  cnpj_formatted: string;
  legal_name: string;
  trade_name: string | null;
  registration_status: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  zip_code: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  notes: string | null;
  /** Ficha comercial: respostas do formulário definido em lib/commercial-form.ts. */
  commercial_form: Record<string, string | number | boolean | null>;
  commercial_form_updated_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CompanyPage = { items: Company[]; total: number; limit: number; offset: number };

export type DocumentCategory =
  | "cartao_cnpj"
  | "contrato_social"
  | "documento_socios"
  | "comprovante_endereco"
  | "cadastro_credito"
  | "contrato_comercial"
  | "outros";

export type DocumentVersion = {
  id: string;
  version: number;
  original_name: string;
  content_type: string;
  size_bytes: number;
  note: string | null;
  uploaded_by: { id: string; full_name: string };
  created_at: string;
};

export type CompanyDocument = {
  id: string;
  company_id: string;
  category: DocumentCategory;
  title: string;
  created_by: { id: string; full_name: string };
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  /** Mais recente primeiro: versions[0] é a atual. */
  versions: DocumentVersion[];
};

export type CompanyDocuments = {
  documents: CompanyDocument[];
  from_leads: {
    id: string;
    lead_id: string;
    original_name: string;
    content_type: string;
    size_bytes: number;
    created_at: string;
    uploaded_by: string;
    station_code: string;
  }[];
  categories: Record<DocumentCategory, string>;
};

export type LeadOutcome = "nova_empresa" | "empresa_existente";
export type LeadQualification = "qualificada" | "nao_qualificada";
export type InterestLevel = "baixo" | "medio" | "alto";
export type LeadDocumentCategory = "contrato_social" | "crlv" | "outro";
/** Documentos esperados que ainda faltam: {categoria: quantidade}. */
export type MissingDocuments = Partial<Record<LeadDocumentCategory, number>>;

export type LeadDocument = {
  id: string;
  category: LeadDocumentCategory;
  original_name: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
};

export type Lead = {
  id: string;
  outcome: LeadOutcome;
  source: string;
  cnpj: string;
  cnpj_formatted: string;
  legal_name: string;
  trade_name: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  qualification: LeadQualification | null;
  secondary_phone: string | null;
  frequent_highway: boolean | null;
  interest_level: InterestLevel | null;
  created_at: string;
  station: { id: string; code: string; name: string };
  created_by: { id: string; full_name: string };
  /** Funcionário responsável pela indicação (pode ser diferente de quem registrou). */
  referred_by: { id: string; full_name: string } | null;
  /** Situação no comercial (etapa e responsável). */
  status: DealStatus | null;
  company: {
    id: string;
    legal_name: string;
    trade_name: string | null;
    cnpj: string;
    cnpj_formatted: string;
  };
};

export type DealStatus = {
  deal_id: string;
  stage_name: string;
  stage_color: string;
  stage_category: StageCategory;
  assignee_name: string | null;
};

export type LeadDetail = Lead & {
  documents: LeadDocument[];
  missing_documents: MissingDocuments;
};

// ---------- Funil comercial (kanban) ----------

export type StageCategory = "aberta" | "ganha" | "perdida";

export type Stage = {
  id: string;
  name: string;
  color: string;
  position: number;
  category: StageCategory;
  is_entry: boolean;
};

export type Pipeline = { id: string; name: string; is_default: boolean; stages: Stage[] };

export type UserRef = { id: string; full_name: string };

export type DealCard = {
  id: string;
  stage_id: string;
  created_at: string;
  stage_entered_at: string;
  closed_at: string | null;
  company: {
    id: string;
    legal_name: string;
    trade_name: string | null;
    cnpj: string;
    cnpj_formatted: string;
  };
  lead: {
    id: string;
    outcome: LeadOutcome;
    qualification: LeadQualification | null;
    interest_level: InterestLevel | null;
    created_at: string;
    station: { id: string; code: string; name: string };
    created_by: UserRef;
    referred_by: UserRef | null;
    documents_count: number;
  };
  assignee: UserRef | null;
};

export type BoardColumn = { stage: Stage; total: number; cards: DealCard[] };
export type Board = { pipeline_id: string; pipeline_name: string; columns: BoardColumn[] };

export type DealEventType = "criado" | "movido" | "atribuido" | "observacao";

export type DealEvent = {
  id: string;
  type: DealEventType;
  actor: UserRef | null;
  from_stage: string | null;
  to_stage: string | null;
  assignee_name: string | null;
  note: string | null;
  created_at: string;
};

export type DealDetail = {
  id: string;
  pipeline_id: string;
  stage: Stage;
  created_at: string;
  stage_entered_at: string;
  closed_at: string | null;
  assignee: UserRef | null;
  company: Company;
  lead: {
    id: string;
    outcome: LeadOutcome;
    created_at: string;
    legal_name: string;
    trade_name: string | null;
    contact_name: string | null;
    phone: string | null;
    secondary_phone: string | null;
    email: string | null;
    notes: string | null;
    qualification: LeadQualification | null;
    frequent_highway: boolean | null;
    interest_level: InterestLevel | null;
    station: { id: string; code: string; name: string };
    created_by: UserRef;
    referred_by: UserRef | null;
    documents: LeadDocument[];
    missing_documents: MissingDocuments;
  };
  events: DealEvent[];
  company_leads_count: number;
};

export type Assignable = { id: string; full_name: string; role: string };

// ---------- Indicadores ----------

export type Analytics = {
  scope: "organizacao" | "posto";
  station_id: string | null;
  period: { days: number; start: string; end: string };
  leads: { total: number; new_company: number; existing_company: number; previous_total: number };
  series: { date: string; total: number; new_company: number }[];
  by_station: {
    station_id: string;
    code: string;
    name: string;
    total: number;
    new_company: number;
    won: number;
  }[];
  by_creator: {
    user_id: string;
    name: string;
    role: string;
    station_code: string | null;
    total: number;
    won: number;
  }[];
  funnel: {
    open: number;
    won: number;
    lost: number;
    conversion_rate: number | null;
    stages: { stage_id: string; name: string; color: string; category: StageCategory; count: number }[];
  };
  sellers: {
    user_id: string;
    name: string;
    assigned: number;
    open: number;
    won: number;
    lost: number;
    conversion_rate: number | null;
  }[];
  timing: {
    avg_hours_to_first_action: number | null;
    avg_days_to_close: number | null;
    waiting_without_action: number;
  };
};

export type LeadPage = { items: Lead[]; total: number; limit: number; offset: number };

export type CnpjCheck = { cnpj: string; cnpj_formatted: string; valid: boolean; exists: boolean };

export type LeadStats = {
  days: number;
  total: number;
  new_company: number;
  existing_company: number;
};

/** Estado padrão devolvido pelas Server Actions de formulário. */
export type FormState = {
  error?: string;
  ok?: string;
  /** Valores enviados, para repreencher o formulário (o React 19 o limpa após a action). */
  values?: Record<string, string>;
};
