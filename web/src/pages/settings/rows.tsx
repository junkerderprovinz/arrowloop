import { useState, type ReactNode } from 'react'

import { FieldRow, Secret } from '../../components/Field'
import { Button } from '../../lib/glimstone/Button'
import { useT } from '../../lib/i18n'

/**
 * Hands out rainbow positions in the order it is asked, so the selectors on a
 * page count through the palette in the order they stand.
 */
export function counter(start = 0): () => number {
  let next = start
  return () => next++
}

/** A count as typed, or null while the field holds no number yet, so emptying it to type anew changes nothing. */
export function wholeNumber(raw: string): number | null {
  const n = parseInt(raw, 10)
  return Number.isFinite(n) ? n : null
}

/** What the server sends in place of a secret it keeps. */
const WITHHELD = '********'

/**
 * A stored secret, shown as "Saved" with a Change button rather than as a
 * field: the server never sends it back, so a field could only show dots that
 * are not the secret. While it is being changed the saved one stays until
 * something is typed, and Keep goes back to it. An empty secret has nothing to
 * protect and is a field straight away.
 */
export function SecretRow({
  label,
  hint,
  value,
  onChange,
  placeholder,
  hidePlaceholderOnFocus,
  children,
}: {
  label: string
  hint?: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
  hidePlaceholderOnFocus?: boolean
  /** A button that ends the row, such as Remove. */
  children?: ReactNode
}) {
  const { t } = useT()
  const [changing, setChanging] = useState(false)
  const stored = value === WITHHELD

  if (stored && !changing) {
    return (
      <FieldRow label={label} hint={hint}>
        <span className="text-subline text-stone-textSub">{t('notify.saved')}</span>
        <Button label={t('notify.change')} labelKey="notify.change" onClick={() => setChanging(true)} />
        {children}
      </FieldRow>
    )
  }
  return (
    <FieldRow label={label} hint={hint}>
      <Secret
        value={stored ? '' : value}
        onChange={onChange}
        placeholder={placeholder}
        hidePlaceholderOnFocus={hidePlaceholderOnFocus}
        autoComplete="off"
        label={label}
      />
      {changing && (
        <Button
          label={t('notify.keep')}
          labelKey="notify.keep"
          onClick={() => {
            setChanging(false)
            onChange(WITHHELD)
          }}
        />
      )}
      {children}
    </FieldRow>
  )
}
