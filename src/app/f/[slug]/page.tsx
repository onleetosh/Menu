import { notFound } from "next/navigation";
import GuestForm from "@/features/selections/components/GuestForm";
import { getFormBySlug } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function GuestFormPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const form = await getFormBySlug(slug);
  if (!form) notFound();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{form.title}</h1>
        <p className="text-stone-600">Choose the menu items for your event, then submit.</p>
      </header>
      <GuestForm slug={form.slug} items={form.items} />
    </div>
  );
}
