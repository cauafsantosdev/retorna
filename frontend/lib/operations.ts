import type { CatalogItem, Equipment } from "./registry";

export type Step = { name: string; color: string; public: boolean };
export type Flow = {
  id: string;
  name: string;
  description: string;
  steps: Step[];
  archived_at: string | null;
};
export type ChecklistTemplate = {
  id: string;
  name: string;
  service_id: string;
  archived_at: string | null;
  items: { description: string; required: boolean }[];
};
export type ChecklistItem = ChecklistTemplate["items"][number] & {
  id: string;
  position: number;
  observation: string;
  completed_at: string | null;
  completed_by_name: string | null;
};
export const quoteLabels = {
  draft: "Rascunho",
  sent: "Enviado",
  approved: "Aprovado",
  rejected: "Rejeitado",
};
export const orderLabels = {
  open: "Aberta",
  finished: "Finalizada",
  canceled: "Cancelada",
};
export type QuoteSummary = {
  id: string;
  number: number;
  version: number;
  status: keyof typeof quoteLabels;
  total: `${number}`;
  customer_id: string;
  equipment_id: string;
  valid_until: string | null;
};
export type QuoteLine = {
  catalog_id: string;
  kind: CatalogItem["kind"];
  quantity: string;
  description: string;
  unit_price: `${number}`;
  subtotal: `${number}`;
};
export type Quote = QuoteSummary & {
  items: QuoteLine[];
  previous_id: string | null;
  sent_at: string | null;
  decision_at: string | null;
  decision_source: string | null;
};
export type QuoteDetail = Quote & {
  can_revise: boolean;
  successor_id: string | null;
  order_id: string | null;
  order_status: keyof typeof orderLabels | null;
};
export type OrderSummary = {
  id: string;
  number: number;
  status: keyof typeof orderLabels;
  customer_name: string;
  equipment_name: string;
  service_name: string;
  created_at: string;
};
export type OrderNotes = {
  diagnosis: string;
  internal_note: string;
  public_note: string;
  instructions: string;
  wait_reason: string;
  publish_wait_reason: boolean;
  due_at: string | null;
};
export const eventLabels = {
  created: "Abertura",
  transition: "Mudança de etapa",
  notes_updated: "Dados técnicos atualizados",
  started: "Execução iniciada",
  finished: "Finalização",
  canceled: "Cancelamento",
  quote_revised: "Revisão de orçamento",
};
export type OrderEvent = {
  id: number;
  action: keyof typeof eventLabels;
  actor_name: string;
  created_at: string;
  from_step: number | null;
  to_step: number | null;
  public: boolean;
  public_note: string;
  internal_note: string;
};
export type Order = OrderSummary &
  OrderNotes & {
    customer_id: string;
    equipment_id: string;
    steps: Step[];
    current_step: number;
    workflow_name: string;
    service_id: string;
    checklist_template_id: string | null;
    checklist_name: string | null;
    checklist_locked: boolean;
    checklist_items: ChecklistItem[];
    started_at: string | null;
    closed_at: string | null;
    quote_id: string | null;
    quote_status: keyof typeof quoteLabels | null;
    events: OrderEvent[];
  };
export const equipmentLabel = (row: Equipment) =>
  `${row.customer.name} · ${row.brand} ${row.model}${row.identifier ? " · " + row.identifier : ""}`;
