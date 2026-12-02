import { useEffect, useState } from 'react'

import { Notice } from './Notice'
import { api } from '../lib/api'
import { followExternal } from '../lib/external'
import { MANUAL } from '../lib/handbook'
import { useT } from '../lib/i18n'
import { useNoticeClosed } from '../lib/notice'
import { hasPartners } from '../lib/pairing'

const ID = 'paired-no-files'

/**
 * Tells a paired instance in the job editor that pairing moves no files, since
 * people who just paired two devices look for the other one among the sides.
 */
export function PairingMovesNoFiles() {
  const { t } = useT()
  const [paired, setPaired] = useState(false)
  const closed = useNoticeClosed(ID)

  useEffect(() => {
    let live = true
    api.connect().then(
      (group) => live && setPaired(hasPartners(group)),
      () => {},
    )
    return () => {
      live = false
    }
  }, [])

  if (!paired || closed) return null
  return (
    <div className="mb-3">
      <Notice
        id={ID}
        action={
          <a
            href={`${MANUAL}installing/#from-the-phone-to-a-computer`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={followExternal}
            className="text-accentInk underline hover:no-underline"
          >
            {t('job.pairedNoFilesHow')}
          </a>
        }
      >
        {t('job.pairedNoFiles')}
      </Notice>
    </div>
  )
}
