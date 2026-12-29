import { Star } from 'lucide-react'

/** Estrelas de 0 a 5. Com `onChange`, vira um seletor (cada estrela é um botão). */
export function Stars({ value, onChange, size = 18, label = 'Nota' }: { value: number; onChange?: (n: number) => void; size?: number; label?: string }) {
  const stars = [1, 2, 3, 4, 5]
  if (!onChange) {
    return (
      <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${label}: ${value} de 5`}>
        {stars.map((n) => <Star key={n} size={size} className={n <= value ? 'fill-[var(--hl,#f2b81c)] text-[var(--hl,#f2b81c)]' : 'text-line'} strokeWidth={1.6} />)}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1" role="radiogroup" aria-label={label}>
      {stars.map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`} onClick={() => onChange(value === n ? n - 1 : n)} className="touch-44 grid place-items-center p-0.5 rounded-full hover:scale-110 transition-transform">
          <Star size={size} className={n <= value ? 'fill-[var(--hl,#f2b81c)] text-[var(--hl,#f2b81c)]' : 'text-ink-soft/50'} strokeWidth={1.6} />
        </button>
      ))}
      <span className="ml-1 text-sm text-ink-soft tabular-nums">{value}/5</span>
    </span>
  )
}
