export const reminderStatuses = {
  scheduled: "Agendado",
  converted: "OS aberta",
  completed: "Concluído",
  canceled: "Cancelado",
} as const;

export const windows = {
  "7": "Próximos 7 dias",
  "30": "Próximos 30 dias",
  "90": "Próximos 90 dias",
  overdue: "Vencidos",
  all: "Todas as datas",
} as const;

export const inactivityStatuses = {
  inactive: "Inativos",
  no_history: "Sem OS finalizada",
} as const;

export const channels = { whatsapp: "WhatsApp", email: "E-mail" } as const;
export const fiscalKinds = { nfe: "NF-e", nfse: "NFS-e" } as const;
export const messageKinds = {
  update: "Atualização de OS",
  reminder: "Lembrete de retorno",
} as const;

type DecimalString = `${number}`;

export type Reminder = {
  id: string;
  customer_id: string;
  equipment_id: string;
  service_id: string;
  customer_name: string;
  equipment_name: string;
  service_name: string;
  source_order_id: string | null;
  generated_order_id: string | null;
  due_date: string;
  interval_days: number | null;
  estimated_amount: DecimalString | null;
  note: string;
  status: keyof typeof reminderStatuses;
  resolved_at: string | null;
};

type OrderReference = {
  id: string;
  number: number;
  status: "open" | "finished" | "canceled";
};

export type ReminderDetail = Reminder & {
  source_order: OrderReference | null;
  generated_order: OrderReference | null;
};

export type OrderReminders = {
  origin: Reminder | null;
  next: Reminder | null;
  service_amount: DecimalString | null;
};

export type InactivityRow = {
  id: string;
  name: string;
  last_finished_on: string | null;
};

export type NotificationRecord = {
  id: string;
  order_id: string | null;
  reminder_id: string | null;
  kind: keyof typeof messageKinds;
  channel: keyof typeof channels;
  subject: string;
  content: string;
  status: "SIMULADO";
  actor_name: string;
  created_at: string;
};

export type FiscalRecord = {
  id: string;
  kind: keyof typeof fiscalKinds;
  reference: string;
  actor_name: string;
  created_at: string;
};

export type DashboardData = {
  start: string;
  end: string;
  revenue: {
    amount: DecimalString;
    finished_count: number;
    unpriced_count: number;
    average_ticket: DecimalString | null;
  };
  top_services: { name: string; count: number; amount: DecimalString }[];
  monthly: { month: string; amount: DecimalString }[];
  open_count: number;
  open_stages: { name: string; count: number }[];
  statuses: Record<"open" | "finished" | "canceled", number>;
  forecast: {
    start: string;
    end: string;
    count: number;
    estimated_amount: DecimalString;
    unpriced_count: number;
    overdue_count: number;
  };
};

export const civilDate = (date: string) => date.split("-").reverse().join("/");

export function queryFilters(
  params: Record<string, string | string[] | undefined>,
  fields: Record<string, Record<string, string>>,
) {
  const query = new URLSearchParams();
  for (const [key, choices] of Object.entries(fields)) {
    const choice = params[key];
    if (typeof choice === "string" && Object.hasOwn(choices, choice))
      query.set(key, choice);
  }
  if (
    typeof params.page === "string" &&
    /^[1-9][0-9]{0,5}$/.test(params.page) &&
    Number(params.page) <= 100000
  ) {
    query.set("page", params.page);
  }
  return query;
}
