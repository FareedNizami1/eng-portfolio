export default function Loading() {
  return (
    <div className="wrap pt-32" role="status" aria-label="Loading project">
      <div className="skeleton h-14 w-3/4 rounded-xl" />
      <div className="skeleton mt-5 h-6 w-1/2 rounded-lg" />
      <div className="skeleton mt-10 aspect-video rounded-[20px]" />
    </div>
  );
}
