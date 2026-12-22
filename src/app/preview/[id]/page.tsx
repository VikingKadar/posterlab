import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewView } from "@/app/preview/[id]/preview-view";
import { readJob, toPublicPreview } from "@/lib/jobs";

export const metadata: Metadata = { title: "Your preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await readJob(id);
  if (!job) notFound();
  return (
    <main>
      <PreviewView initial={toPublicPreview(job)} />
    </main>
  );
}
