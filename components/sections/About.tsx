import { about } from "@/content/site";

export function About() {
  return (
    <section id="about" className="tone-b">
      <div className="wrap band grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20">
        <div>
          <h2 className="h-section">About me</h2>
          <div className="mt-8 max-w-[60ch] space-y-5 text-xl leading-relaxed">
            {about.paragraphs.map((p) => <p key={p}>{p}</p>)}
          </div>
        </div>
        <dl className="self-end">
          {about.skills.map((s) => (
            <div key={s.group} className="border-t border-line py-5">
              <dt className="font-display text-lg text-strong">{s.group}</dt>
              <dd className="mt-1">{s.items}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
