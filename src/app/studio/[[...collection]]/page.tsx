import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { studioEnabled } from "@/lib/studio-mode";
import { collections } from "@/lib/studio-flow";
import { Studio } from "@/components/studio/studio";
import "@/components/studio/studio.css";

type Props = { params: Promise<{ collection?: string[] }> };

async function resolve({ params }: Props) {
  if (!studioEnabled()) notFound();
  const segments = (await params).collection ?? [];
  if (segments.length === 0) return null;
  const collection = collections.find(item => item.path === segments[0]);
  if (!collection || segments.length !== 1) notFound();
  return collection;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const collection = await resolve(props);
  return {
    title: collection?.name ?? "Portrait studio",
    description: collection?.lead ?? "Explore example portraits for pets, men and the companions we remember.",
    robots: { index: false, follow: false },
    openGraph: null,
  };
}

export default async function StudioPage(props: Props) {
  const collection = await resolve(props);
  return <Studio key={collection?.path ?? "home"} collection={collection} />;
}
