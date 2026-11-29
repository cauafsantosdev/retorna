export const roles = {
  admin: "Administrador",
  attendant: "Atendente",
  technician: "Técnico",
} as const;

export type Role = keyof typeof roles;

export type Session = {
  name: string;
  role: Role;
  company_name: string;
  permissions: string[];
  csrf_token: string;
};

export type Company = {
  name: string;
  email: string | null;
  phone: string | null;
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
};
