import { notFound } from "next/navigation";
import { CollectionPage } from "@/components/storefront/collection-page";
import { flowsEnabled } from "@/lib/flows-mode";

export const metadata = { title: "Portraits for Him", robots: { index: false, follow: false } };

export default function Page() {
  if (!flowsEnabled()) notFound();
  return <CollectionPage styleId="M2"/>;
}
