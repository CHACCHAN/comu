import type { ReactNode } from "react";
import { cx } from "./cx";

type Size = "md" | "lg" | "xl";

const SIZE: Record<Size, string> = {
  md: "rounded-sm px-4 py-1.5 text-lg",
  lg: "rounded-sm px-4 py-1.5 text-lg lg:px-5 lg:py-2 lg:text-xl",
  xl: "rounded-md px-[0.5em] py-[0.18em] text-3xl sm:text-4xl lg:text-5xl",
};

/** 部屋の名札。部屋の名前は、どの画面でもこの形で出す。 */
export function Plate({
  size = "md",
  className,
  children,
}: {
  size?: Size;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-block max-w-full bg-plate font-bold text-on-plate leading-snug",
        SIZE[size],
        className,
      )}
    >
      {children}
    </span>
  );
}
