import { componentText } from '@glimstone/core'
import { ConfirmButton, type ConfirmButtonProps } from '@glimstone/react/ConfirmButton'
import { useMemo } from 'react'

import { useT } from '../lib/i18n'

/** GlimStone's ConfirmButton, asking in the app's language. */
export function AskButton(props: Omit<ConfirmButtonProps, 'text'>) {
  const { lang } = useT()
  const words = useMemo(() => componentText(lang).confirmButton, [lang])
  return <ConfirmButton text={words} {...props} />
}
