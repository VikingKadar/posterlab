import { copy, fillCopy } from "@/lib/copy";
import { SUPPORT_EMAIL } from "@/lib/site-config";

export function TrustTable({ founderName, supportEmail }: { founderName: string; supportEmail: string }) {
  const rows = (copy.trust.rows as string[][]).map(([term, text]) => [
    term,
    fillCopy(text ?? "", { SUPPORT_EMAIL: supportEmail || SUPPORT_EMAIL }),
  ]);
  return (
    <section className="mx-auto max-w-2xl px-5 py-14" aria-labelledby="trust-heading">
      <h2 id="trust-heading" className="font-serif text-h2 text-balance lg:text-h2-lg">
        {copy.trust.title}
      </h2>
      <dl className="mt-5 border-b border-rule">
        {rows.map(([term, text]) => (
          <div key={term} className="border-t border-rule py-3 sm:grid sm:grid-cols-[170px_1fr]">
            <dt className="font-semibold">{term}</dt>
            <dd className="text-umber">
              {term === "Who answers" ? (
                <>
                  {founderName}, who runs Posterlab.{" "}
                  <a href={`mailto:${supportEmail}`} className="text-ink underline underline-offset-4 hover:text-burgundy">
                    {supportEmail}
                  </a>
                </>
              ) : (
                text
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
