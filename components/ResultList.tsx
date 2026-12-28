import type { Result } from "@/lib/types";

export function ResultList({ results, className = "" }: { results: Result[]; className?: string }) {
  return (
    <dl className={`flex flex-wrap gap-x-10 gap-y-5 ${className}`}>
      {results.map((r) => (
        <div key={r.label} className="flex flex-col-reverse justify-end">
          <dt className="max-w-[20ch] leading-snug">{r.label}</dt>
          <dd className={`font-display leading-none tracking-tight text-accent ${r.value.length > 6 ? "py-1 text-3xl" : "text-[2.75rem]"}`}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
