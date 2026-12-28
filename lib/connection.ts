type Connection = { saveData?: boolean; effectiveType?: string };

/** True on slow or metered connections, where 3D loads only when the visitor asks for it. */
export const isSlow = () => {
  const c = (navigator as Navigator & { connection?: Connection }).connection;
  return Boolean(c?.saveData || (c?.effectiveType && c.effectiveType !== "4g"));
};
