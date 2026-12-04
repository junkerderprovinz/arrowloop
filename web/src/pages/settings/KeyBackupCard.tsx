import { copyText } from '@glimstone/core'
import { Card } from '@glimstone/react/Card'
import { useState } from 'react'

import { IconCheck, IconClose, IconCopy } from '../../components/glyphs'
import { api } from '../../lib/api'
import { errorText } from '../../lib/errorText'
import { Button } from '../../lib/glimstone/Button'
import { useT } from '../../lib/i18n'
import { wantsSignIn, withPassword } from '../../lib/signIn'
import { useToast } from '../../lib/toast'
import { CardFoot } from './pairing/parts'

/**
 * The install's key, shown on request for a backup. A copied configuration
 * opens nothing without it, so a move needs it beside the files.
 */
export function KeyBackupCard({ hueIndex }: { hueIndex: number }) {
  const { t } = useT()
  const push = useToast()
  const [key, setKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  async function show() {
    setBusy(true)
    try {
      setKey((await withPassword(() => api.showKey())).key)
    } catch (e) {
      // The password question was closed, or the page went to the sign-in.
      if (!wantsSignIn(e)) push(errorText(t, e), 'fail')
    } finally {
      setBusy(false)
    }
  }

  function hide() {
    setKey(null)
    setCopied(false)
  }

  return (
    <div data-new="key-backup">
      <Card title={t('appKey.title')} hint={t('appKey.hint')} hueIndex={hueIndex} data-key-card>
        <p className="glim-signin-tile-text">{t('appKey.move')}</p>
        {key && <code className="block select-all break-all rounded-control bg-stone-surface2 p-3 font-mono text-body text-stone-text">{key}</code>}
        <CardFoot>
          {key ? (
            <>
              <Button label={t('common.close')} labelKey="common.close" glyph={<IconClose />} onClick={hide} />
              <Button
                label={copied ? t('common.copied') : t('common.copy')}
                labelKey={copied ? 'common.copied' : 'common.copy'}
                glyph={copied ? <IconCheck /> : <IconCopy />}
                onClick={() => void copyText(key).then(setCopied)}
              />
            </>
          ) : (
            <Button label={t('appKey.show')} labelKey="appKey.show" busy={busy} disabled={busy} onClick={() => void show()} />
          )}
        </CardFoot>
      </Card>
    </div>
  )
}
