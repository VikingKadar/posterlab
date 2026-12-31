import { cookies } from "next/headers";
import { listJobs } from "@/lib/jobs";
import { SESSION_COOKIE } from "@/lib/session";
import { remainingPreviews } from "@/lib/preview-availability";
import { MAX_UPLOAD_MB } from "@/lib/uploads";
import { getCollectionForStyle, sceneForStyle } from "@/lib/collections";
import { CollectionPicker } from "./picker";

export async function CollectionPage({ styleId, offerSlug }: {styleId: string; offerSlug?: string}) {
  const collection = getCollectionForStyle(styleId);
  const scene = sceneForStyle(styleId) ?? collection.styles.find(s => s.id === collection.hero)!;
  const left = await remainingPreviews();
  const sid = (await cookies()).get(SESSION_COOKIE)?.value;
  // Only for the local store. Pass minimal rows from this browser, never entire jobs.
  const recent = sid && /^[a-f0-9]{32}$/.test(sid) && left === 0
    ? (await listJobs()).filter(j => j.sessionId === sid && j.status === "ready" &&
        Date.parse(j.deleteAfter) > Date.now() && !j.paidAt)
        .slice(0, 2).map(j => ({ id: j.id, title: sceneForStyle(j.styleId)?.name ?? "Portrait" }))
    : [];
  return <CollectionPicker key={scene.id + ":" + (offerSlug ?? "")} initialScene={scene} recent={recent}
    collection={collection} left={left} maxMb={MAX_UPLOAD_MB} offerSlug={offerSlug}/>;
}
