import { Building2, History } from "lucide-react";
import ui from "@/components/ui.module.css";
import { OUTCOME_LABEL } from "@/lib/leads";
import type { LeadOutcome } from "@/lib/types";

export function OutcomeBadge({ outcome }: { outcome: LeadOutcome }) {
  return outcome === "nova_empresa" ? (
    <span className={ui.badge}>
      <Building2 size={12} aria-hidden /> {OUTCOME_LABEL[outcome]}
    </span>
  ) : (
    <span className={ui.badgeOff}>
      <History size={12} aria-hidden /> {OUTCOME_LABEL[outcome]}
    </span>
  );
}
