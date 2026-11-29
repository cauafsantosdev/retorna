import { AccessDenied } from "@/components/access-denied";
import { CompanyForm } from "@/components/company-form";
import type { Company } from "@/lib/auth";
import { readAdminData, requireSession } from "@/lib/session.server";

export default async function CompanySettings() {
  const session = await requireSession();
  const company = await readAdminData<Company>("/company");
  if (!company) return <AccessDenied />;
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Empresa
      </h1>
      <p className="mt-2 text-muted-foreground">
        Identificação e contatos fictícios da empresa.
      </p>
      <CompanyForm company={company} csrf={session.csrf_token} />
    </>
  );
}
