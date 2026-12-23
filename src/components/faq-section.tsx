import { faqEntries } from "@/lib/content";
import { copy } from "@/lib/copy";

export function FaqSection() {
  const entries = faqEntries();
  if (entries.length === 0) return null;
  return (
    <section id="faq" className="mx-auto max-w-2xl px-5 py-14" aria-labelledby="faq-heading">
      <h2 id="faq-heading" className="font-serif text-h2 text-balance lg:text-h2-lg">
        {copy.faq_section.title}
      </h2>
      <dl className="mt-5 border-b border-rule">
        {entries.map((entry) => (
          <div key={entry.q} className="border-t border-rule py-4">
            <dt className="font-semibold">{entry.q}</dt>
            <dd className="mt-1 text-umber">{entry.a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
