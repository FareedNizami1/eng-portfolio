import { certificates, courses, schools } from "@/content/education";
import { showDrafts } from "@/lib/content";
import { Logo } from "../Logo";

export function Education() {
  const [current, ...earlier] = schools;
  return (
    <section id="education" className="wrap pt-[clamp(5rem,10vw,8.5rem)]">
      <h2 className="h-section">Education</h2>
      <div className="mt-12 grid gap-10 md:mt-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <div className="flex flex-col gap-7 tone-b rounded-[28px] p-7 sm:p-10">
          <Logo file={current.logo} name={current.name} className="h-36 w-36" />
          <div>
            <h3 className="h-item text-strong">{current.name}</h3>
            <p className="mt-3 text-xl">{current.degree}</p>
            <p className="mt-1">{current.period}</p>
          </div>
          <ul className="flex flex-wrap gap-x-8 gap-y-2 font-semibold">{current.details.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
        <ul className="flex flex-col justify-center gap-12">
          {earlier.map((s) => (
            <li key={s.name} className="flex items-start gap-5">
              <Logo file={s.logo} name={s.name} />
              <div>
                <h3 className="text-2xl leading-tight text-strong">{s.name}</h3>
                <p className="mt-1.5 font-semibold">{s.degree}</p>
                <p className="quiet text-[0.9375rem]">{s.period}</p>
                <p className="mt-2">{s.details.join(", ")}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Courses() {
  if (!courses.length && !showDrafts) return null;
  const providers = [...new Set(courses.map((c) => c.provider))];
  return (
    <section id="courses" className="wrap pt-24">
      <h2 className="h-item text-strong">Courses</h2>
      {courses.length ? (
        // Each school is named once, and its terms sit side by side, so every column starts on the same line.
        providers.map((provider) => {
          const own = courses.filter((c) => c.provider === provider);
          const terms = [...new Set(own.map((c) => c.date))];
          return (
            <div key={provider} className="mt-6 pt-6 not-first-of-type:mt-10">
              <h3 className="text-xl text-strong">{provider}</h3>
              <div className="mt-5 grid gap-x-16 gap-y-10 md:grid-cols-2">
                {terms.map((term) => (
                  <div key={term ?? "all"} className={term ? "" : "md:col-span-2"}>
                    {term && <p className="quiet">{term}</p>}
                    <ul className={term ? "mt-2" : "grid gap-x-16 md:grid-cols-2"}>
                      {own.filter((c) => c.date === term).map((c) => (
                        <li key={c.name} className="border-t border-line py-4">
                          <p className="text-lg font-semibold">{c.name}</p>
                          {c.learned && <p className="quiet mt-1 max-w-[66ch]">{c.learned}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          );
        })
      ) : (
        <p className="mt-6 rounded-2xl border-2 border-dashed border-line p-6">
          Placeholder: your courses go here. This box shows only in previews, and the section stays off the live site until you add one.
        </p>
      )}
    </section>
  );
}

export function Certifications() {
  if (!certificates.length) return null;
  return (
    <section id="certifications" className="wrap pb-[clamp(5rem,10vw,8.5rem)] pt-24">
      <h2 className="h-item text-strong">Certifications</h2>
      <ul className="mt-6 border-b border-line">
        {certificates.map((c) => (
          <li key={c.name} className="flex flex-wrap items-center justify-between gap-x-10 gap-y-2 border-t border-line py-5">
            <p className="font-display text-xl sm:text-2xl">{c.name}</p>
            {(c.issuer || c.date) && <p className="quiet">{[c.issuer, c.date].filter(Boolean).join(", ")}</p>}
            {c.href && <a className="link" href={c.href}>See certificate<span className="sr-only">: {c.name}</span></a>}
          </li>
        ))}
      </ul>
    </section>
  );
}
