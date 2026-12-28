import type { Paper } from "@/lib/types";

/** The research a project builds on, with a link to each publisher's page */
export function Papers({ papers, also }: { papers: Paper[]; also?: string }) {
  return (
    <section id="papers" className="wrap mt-20 scroll-mt-20" aria-labelledby="papers-title">
      <h2 id="papers-title" className="h-item">Research it builds on</h2>
      <ol className="mt-6">
        {papers.map((p) => (
          <li key={p.href} className="grid gap-x-10 gap-y-2 border-t border-line py-6 md:grid-cols-[5rem_minmax(0,7fr)_minmax(0,5fr)]">
            <span className="font-display text-xl text-accent">{p.year}</span>
            <div>
              <a href={p.href} target="_blank" rel="noreferrer" className="link text-lg">{p.title}<span className="sr-only"> (opens in a new tab)</span></a>
              <p className="mt-1">{p.authors}. <cite className="quiet">{p.where}</cite></p>
            </div>
            <p>{p.used}</p>
          </li>
        ))}
      </ol>
      {also && <p className="quiet border-t border-line pt-6">{also}</p>}
    </section>
  );
}
