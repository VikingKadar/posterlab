import { CollectionExamples, collectionMetadata } from "@/components/storefront/collection-examples";
import { CollectionPage } from "@/components/storefront/collection-page";
import { flowsEnabled } from "@/lib/flows-mode";

export function generateMetadata() {
  return collectionMetadata("memorial");
}

export default function Page() {
  if (!flowsEnabled()) return <CollectionExamples group="memorial" />;
  return <CollectionPage styleId="C1"/>;
}
