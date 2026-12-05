/** The fonts the editor offers, with real fallback stacks so the editor and the public site render identically. */
const STACKS: Record<string, string> = {
  Inter: 'Inter, "Instrument Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
  Arial: "Arial, Helvetica, sans-serif",
  Georgia: 'Georgia, "Times New Roman", serif',
  "Times New Roman": '"Times New Roman", Times, serif',
  Verdana: "Verdana, Geneva, sans-serif",
};

export function fontStack(name: string | undefined): string {
  if (!name) return STACKS.Inter;
  return STACKS[name] ?? `"${name.replace(/"/g, "")}", ${STACKS.Inter}`;
}
