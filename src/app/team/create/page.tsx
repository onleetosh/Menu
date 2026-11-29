import Link from "next/link";
import FormBuilder from "@/components/FormBuilder";
import { listTemplates } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function CreateFormPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/" className="text-sm underline">
            ← Home
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">Create a form</h1>
        </div>
        <Link href="/team/forms" className="btn-secondary">
          Review forms
        </Link>
      </header>
      <FormBuilder templates={await listTemplates()} />
    </div>
  );
}
