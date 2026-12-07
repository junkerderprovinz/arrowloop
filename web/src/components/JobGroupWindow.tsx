import { useState } from 'react'
import type { HueChoiceText } from '@glimstone/core'
import { HueChoice } from '@glimstone/react/HueChoice'

import { Dialog } from './Dialog'
import { FieldRow, Text } from './Field'
import { SettingRow } from './SettingRow'
import { IconClose, IconSave } from './glyphs'
import { Button } from '../lib/glimstone/Button'
import { useT, type TranslationKey } from '../lib/i18n'
import { JOB_COLORS, hueOf, type JobColor, type JobGroup } from '../lib/jobGroups'

/** HueChoice's words in the app's own colour names, which the list's colour filter uses as well. */
export function useHueText(): HueChoiceText {
  const { t } = useT()
  const names = Object.fromEntries(JOB_COLORS.map((color) => [color, t(`color.${color}` as TranslationKey)])) as Record<JobColor, string>
  return { ...names, none: t('color.none'), own: t('color.own'), ownHint: t('color.ownHint') }
}

/** The window that names a new group or changes one: its name and its colour. */
export function JobGroupWindow({
  group,
  taken,
  onSave,
  onClose,
}: {
  /** The group to change, or a new one with an empty name. */
  group: JobGroup
  /** The other groups' names, since two of one name could not be told apart. */
  taken: string[]
  onSave: (group: JobGroup) => void
  onClose: () => void
}) {
  const { t } = useT()
  const hues = useHueText()
  const [name, setName] = useState(group.name)
  const [color, setColor] = useState(group.color)
  const trimmed = name.trim()
  const clash = taken.includes(trimmed)

  return (
    <Dialog
      title={group.name ? t('groups.edit') : t('groups.add')}
      hueIndex={hueOf(color)}
      width="wide"
      onClose={onClose}
      footer={
        <>
          <Button label={t('confirm.cancel')} labelKey="confirm.cancel" glyph={<IconClose />} onClick={onClose} />
          <Button
            label={t('edit.save')}
            labelKey="edit.save"
            glyph={<IconSave />}
            tone="accent"
            disabled={!trimmed || clash}
            onClick={() => onSave({ ...group, name: trimmed, ...(color ? { color } : { color: undefined }) })}
          />
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FieldRow label={t('groups.name')} hint={clash ? t('groups.nameTaken') : undefined}>
          <Text value={name} onChange={setName} placeholder={t('groups.namePlaceholder')} label={t('groups.name')} />
        </FieldRow>
        <SettingRow label={t('edit.color')} hint={t('groups.colorHint')}>
          <HueChoice value={color} onChange={setColor} label={t('edit.color')} text={hues} />
        </SettingRow>
      </div>
    </Dialog>
  )
}

/** A fresh id for a group made here. */
export function newGroupId(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
