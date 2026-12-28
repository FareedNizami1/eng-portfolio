import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap flex min-h-[70svh] flex-col items-start justify-center gap-6 pt-24">
      <h1 className="h-section">This page doesn&apos;t exist</h1>
      <p>The link may be old, or the project may have moved.</p>
      <Link href="/#projects" className="btn btn-fill">See all projects</Link>
    </div>
  );
}
