import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PreviewView } from "@/app/preview/[id]/preview-view";
import { publicOrigin } from "@/lib/env";
import { readJob, toPublicPreview } from "@/lib/jobs";
import { buildRecoveryUrl, verifyRecoveryToken } from "@/lib/recovery-link";

export const metadata: Metadata = { title: "Your preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ r?: string }>;
}) {
  const { id } = await params;
  const { r } = await searchParams;
  const job = await readJob(id);
  if (!job) notFound();

  // A recovery link is signed for a specific preview id; an invalid or mismatched token
  // is ignored (the preview is still shown), a valid one simply restores the visitor.
  const validRecovery = r ? verifyRecoveryToken(id, r) : false;
  const recoveryUrl = buildRecoveryUrl(id, publicOrigin());

  return (
    <main>
      <PreviewView initial={toPublicPreview(job)} recoveryUrl={recoveryUrl} recoveryValid={validRecovery} />
    </main>
  );
}
