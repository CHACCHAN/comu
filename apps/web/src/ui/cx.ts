/** class の名前をつなぐ。false・null・undefined は捨てる。 */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
