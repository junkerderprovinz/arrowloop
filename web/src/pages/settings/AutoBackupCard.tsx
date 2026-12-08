import { useEffect, useState } from 'react'

import { FolderPicker } from '../../components/FolderPicker'
import { FieldRow, NumberField, Text } from '../../components/Field'
import { IconFolder } from '../../components/glyphs'
import { Since } from '../../components/Since'
import { TimePicker } from '../../components/TimePicker'
import { ToggleRow } from '../../components/ToggleRow'
import { api, type AutoBackups, type Settings } from '../../lib/api'
import { passwordButton } from '../../lib/backupKey'
import { errorText } from '../../lib/errorText'
import { Button } from '../../lib/glimstone/Button'
import { Card } from '../../lib/glimstone/Card'
import { PasswordField } from '../../lib/glimstone/PasswordField'
import { useT } from '../../lib/i18n'
import { BackupRow } from './BackupRow'
import { Reading, useEngineSettings } from './engineSettings'
import { SettingsRow } from './rows'

/** The copies of the setup the engine keeps on its own, and the one made by hand. */
export function AutoBackupCard({ hueIndex }: { hueIndex: number }) {
  const { t } = useT()
  const { loaded, draft, patch, error } = useEngineSettings()
  const [state, setState] = useState<AutoBackups | null>(null)
  const [picking, setPicking] = useState(false)
  /** The backup password being typed. The one saved never comes back from the engine. */
  const [password, setPassword] = useState('')
  const [locking, setLocking] = useState(false)
  const [lockError, setLockError] = useState<string | null>(null)

  // Read again after every save, since a new folder or a smaller count
  // changes what is there.
  useEffect(() => {
    api.autoBackups().then(setState, () => setState(null))
  }, [loaded])

  if (!loaded) return <Reading title={t('autoBackup.title')} error={error} hueIndex={hueIndex} />

  const auto = draft.autoBackup ?? {}
  const set = (next: NonNullable<Settings['autoBackup']>) => patch({ autoBackup: { ...auto, ...next } })
  const on = !auto.off
  const latest = state?.files[0]
  const failed = state?.last?.error
  const leftOut = state?.last?.targetsLeftOut

  function lock(next: string) {
    setLocking(true)
    setLockError(null)
    api
      .setBackupPassword(next)
      .then((s) => {
        setState(s)
        setPassword('')
      })
      .catch((e: Error) => setLockError(errorText(t, e)))
      .finally(() => setLocking(false))
  }

  return (
    <div data-new="auto-backup">
      <Card title={t('autoBackup.title')} hint={t('autoBackup.hint')} hueIndex={hueIndex}>
        <ToggleRow label={t('autoBackup.on')} checked={on} onChange={(next) => set({ off: !next })} />
        {/* Absent rather than dimmed while it is off, as the anomaly notes. */}
        {on && (
          <>
            <SettingsRow label={t('autoBackup.everyDays')} hint={t('autoBackup.everyDaysHint')}>
              <NumberField
                value={auto.everyDays ?? 1}
                min={1}
                max={365}
                label={t('autoBackup.everyDays')}
                onChange={(everyDays) => set({ everyDays })}
              />
            </SettingsRow>
            <SettingsRow label={t('autoBackup.at')} hint={t('autoBackup.atHint')}>
              <TimePicker value={auto.at ?? '03:00'} label={t('autoBackup.at')} onChange={(at) => set({ at })} />
            </SettingsRow>
            <SettingsRow label={t('autoBackup.keep')} hint={t('autoBackup.keepHint')}>
              <NumberField
                value={auto.keep ?? 7}
                min={1}
                max={1000}
                label={t('autoBackup.keep')}
                onChange={(keep) => set({ keep })}
              />
            </SettingsRow>
            <FieldRow label={t('autoBackup.folder')} hint={t('autoBackup.folderHint')} width="w-[31rem]">
              <span className="flex w-full flex-wrap items-center gap-2 [&>input]:min-w-[12rem] [&>input]:flex-1">
                <Text
                  value={auto.folder ?? ''}
                  onChange={(folder) => set({ folder })}
                  placeholder={auto.folder ? '' : state?.folder}
                  label={t('autoBackup.folder')}
                  mono
                />
                <Button label={t('pick.title')} labelKey="pick.title" glyph={<IconFolder />} onClick={() => setPicking(true)} />
              </span>
              <FolderPicker
                open={picking}
                start={auto.folder || state?.folder}
                onClose={() => setPicking(false)}
                onPick={(folder) => {
                  set({ folder })
                  setPicking(false)
                }}
              />
            </FieldRow>
            <FieldRow label={t('autoBackup.password')} hint={t('autoBackup.passwordHint')} width="w-[40rem]">
              <span
                data-row="backup-password"
                className="flex w-full flex-wrap items-center gap-2 sm:flex-nowrap [&>.glim-secret]:min-w-[12rem] [&>.glim-secret]:flex-1"
              >
                <PasswordField
                  value={password}
                  autoComplete="new-password"
                  placeholder={state?.locked ? t('autoBackup.passwordKept') : ''}
                  text={{ show: t('secret.show'), hide: t('secret.hide') }}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <Button
                  label={t(passwordButton(!!state?.locked))}
                  labelKey={passwordButton(!!state?.locked)}
                  busy={locking}
                  disabled={!password || locking}
                  onClick={() => lock(password)}
                />
                {state?.locked && (
                  <Button
                    label={t('autoBackup.passwordRemove')}
                    labelKey="autoBackup.passwordRemove"
                    disabled={locking}
                    onClick={() => lock('')}
                  />
                )}
              </span>
            </FieldRow>
            {lockError && <p className="text-subline text-statusFail">{lockError}</p>}
          </>
        )}
        <SettingsRow label={t('autoBackup.latest')}>
          <span className="text-body text-stone-textSub">{latest ? <Since when={latest.made} /> : t('autoBackup.none')}</span>
        </SettingsRow>
        {failed && <p className="text-subline text-statusFail">{t('autoBackup.failed', { error: failed })}</p>}
        {leftOut && <p className="text-subline text-statusFail">{t('autoBackup.noTargets', { error: leftOut })}</p>}
        <BackupRow />
      </Card>
    </div>
  )
}
