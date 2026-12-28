import { engineeringJobs, otherJobs } from "@/content/experience";
import { Logo } from "../Logo";
import { ResultList } from "../ResultList";

export function Experience() {
  return (
    <section id="experience" className="tone-a">
      <div className="wrap band">
        <h2 className="h-section">Experience</h2>
        <ol className="mt-12 md:mt-16">
          {engineeringJobs.map((job) => (
            <li key={job.company} className="grid gap-x-14 gap-y-7 border-t border-line py-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
              <div className="flex items-start gap-5">
                <Logo file={job.logo} name={job.company} />
                <div>
                  <h3 className="text-2xl leading-tight text-strong">{job.company}</h3>
                  <p className="mt-1.5 font-semibold">{job.role}</p>
                  <p className="quiet text-[0.9375rem]">{job.period}{job.place && `, ${job.place}`}</p>
                </div>
              </div>
              <div>
                {job.results && <ResultList results={job.results} className="mb-7" />}
                <ul className="max-w-[66ch] space-y-3 text-lg leading-relaxed">
                  {job.points.map((p) => <li key={p}>{p}</li>)}
                </ul>
              </div>
            </li>
          ))}
        </ol>
        <h3 className="border-t border-line pt-12 text-2xl text-strong">Alongside my studies</h3>
        <ul className="mt-7 grid gap-10 md:grid-cols-2 md:gap-14">
          {otherJobs.map((job) => (
            <li key={job.company} className="flex items-start gap-5">
              <Logo file={job.logo} name={job.company} className="h-18 w-18 p-2!" />
              <div>
                <p className="font-semibold text-strong">{job.role}, {job.company}</p>
                <p className="quiet text-[0.9375rem]">{job.period}</p>
                {job.points.map((p) => <p key={p} className="mt-2">{p}</p>)}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
