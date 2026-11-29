import type { Attachment } from "./evidence";
import type { orderLabels, QuoteLine, QuoteSummary } from "./operations";

export const portalTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export type LinkStatus = { expires_at: string | null };
export type IssuedLink = { expires_at: string; url: string };

export type PortalQuote = Pick<
  QuoteSummary,
  "number" | "version" | "total" | "valid_until"
> & {
  status: "sent" | "approved" | "rejected";
  sent_at: string;
  decision_at: string | null;
  can_decide: boolean;
  items: Pick<
    QuoteLine,
    "description" | "quantity" | "unit_price" | "subtotal"
  >[];
};

export type PortalEvidence = Pick<
  Attachment,
  "category" | "caption" | "media_type" | "created_at"
> & { reference: string };

export type PortalOrder = {
  number: number;
  company: string;
  service: string;
  equipment: string;
  stage: string | null;
  status: keyof typeof orderLabels;
  timeline: { stage: string; note: string; at: string }[];
  public_note: string;
  instructions: string;
  wait_reason: string;
  due_at: string | null;
  overdue: boolean;
  closed_at: string | null;
  quote: PortalQuote | null;
  evidence: PortalEvidence[];
};
