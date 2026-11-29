export const catalogKinds = {
  service: "Serviço",
  part: "Peça",
  material: "Material",
} as const;

type CatalogKind = keyof typeof catalogKinds;

export const directories = {
  clientes: {
    href: "/clientes",
    api: "/customers",
    title: "Clientes",
    create: "Novo cliente",
    description: "Consulte contatos, equipamentos e dados de atendimento.",
    read: "customers:read",
    write: "customers:write",
  },
  equipamentos: {
    href: "/equipamentos",
    api: "/equipment",
    title: "Equipamentos",
    create: "Novo equipamento",
    description: "Consulte os equipamentos e seus vínculos com clientes.",
    read: "equipment:read",
    write: "equipment:write",
  },
  catalogo: {
    href: "/catalogo",
    api: "/catalog",
    title: "Catálogo",
    create: "Novo item",
    description: "Consulte os serviços, peças, materiais e preços unitários.",
    read: "catalog:read",
    write: "catalog:write",
  },
} as const;

export type Directory = keyof typeof directories;

type BaseRecord = {
  id: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type Customer = BaseRecord & {
  name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
};

export type Equipment = BaseRecord & {
  category: string;
  brand: string;
  model: string;
  identifier: string | null;
  notes: string | null;
  customer: Pick<Customer, "id" | "name">;
};

export type CatalogItem = BaseRecord & {
  name: string;
  description: string | null;
  kind: CatalogKind;
  unit_price: string;
};

export type RegistryRecord = Customer | Equipment | CatalogItem;

export type Page<T> = {
  items: T[];
  page: number;
  page_size: number;
  total: number;
};

export const recordName = (record: RegistryRecord) =>
  "customer" in record ? `${record.brand} ${record.model}` : record.name;

export const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
