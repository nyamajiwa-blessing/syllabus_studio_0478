/** Syllabus reference shown on every screen, so activities map back to the syllabus. */
export function SyllabusBadge({ refs }: { refs: readonly string[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1" aria-label={`Syllabus ${refs.join(', ')}`}>
      {refs.map((ref) => (
        <span
          key={ref}
          className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-code text-xs font-bold text-fg"
        >
          {ref}
        </span>
      ))}
    </span>
  );
}

export function PaperBadge({ paper }: { paper: 1 | 2 }) {
  return (
    <span
      // Text uses the surface colour so it contrasts with the paper colour in every theme.
      className={`rounded px-1.5 py-0.5 text-xs font-bold text-surface ${paper === 1 ? 'bg-paper1' : 'bg-paper2'}`}
    >
      Paper {paper}
    </span>
  );
}
