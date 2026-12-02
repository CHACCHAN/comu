import type { ReactNode } from "react";

/** 面の見出し（その面に 1 つ）。 */
export function PageHeading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h1 id={id} className="font-display text-2xl font-extrabold leading-snug md:text-3xl">
      {children}
    </h1>
  );
}

/** 段の見出し（面の中の、組の名前）。 */
export function SectionHeading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="font-display text-xl font-extrabold leading-snug md:text-2xl">
      {children}
    </h2>
  );
}
