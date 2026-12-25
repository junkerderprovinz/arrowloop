import {
  CONNECTION_STATE_TEXT,
  connectionButtons,
  connectionStateBadge,
  connectionTestFace,
  connectionTile,
  watchButtonRowFit,
  type ConfirmVerb,
} from '@glimstone/core'
import { Badge } from '@glimstone/react/Badge'
import { Button } from '@glimstone/react/Button'
import type { ConnectionAction as PackageAction, ConnectionRowProps as PackageProps } from '@glimstone/react/ConnectionRow'
import { BrandMark } from '@glimstone/react/ReadmeButton'
import { IconCheck, IconClose, IconPencil, IconTrash } from '@glimstone/react/glyphs'
import type { ReactNode } from 'react'

import { useNarrow } from '../lib/narrow'
import { AskButton } from './AskButton'

/** What a button asks on its first press; only the second runs it. */
export interface Ask {
  verb?: ConfirmVerb
  question?: string
}

export type ConnectionAction = PackageAction & { ask?: Ask }

export interface ConnectionRowProps extends Omit<PackageProps, 'actions'> {
  actions?: ConnectionAction[]
  /** What Remove asks, "Really remove?" by default. */
  removeAsk?: Ask
  /** What goes with a removal, in the button's bubble. */
  removeHint?: string
}

/**
 * GlimStone's ConnectionRow with a Remove that asks on its own button, which
 * the package's row has no prop for.
 */
export function ConnectionRow({
  name,
  mark,
  status,
  state,
  stateLabel,
  stateText = CONNECTION_STATE_TEXT,
  badges,
  children,
  control,
  test,
  actions,
  text,
  labelKeys,
  onTest,
  onEdit,
  onRemove,
  removeAsk = { verb: 'remove' },
  removeHint,
  className,
  ...rest
}: ConnectionRowProps) {
  const narrow = useNarrow()
  const tile = connectionTile(mark)
  const badge = connectionStateBadge(state, stateText, stateLabel)
  const buttons: ConnectionAction[] = connectionButtons(
    { actions, test, text, labelKeys, onTest, onEdit, onRemove },
    { test: <IconCheck />, edit: <IconPencil />, remove: <IconTrash /> },
  )

  return (
    <div data-glim="ConnectionRow" role="group" aria-label={name} {...rest} className={`glim-well glim-connection ${className ?? ''}`.trim()}>
      <span className="glim-connection-tile" style={tile.style} aria-hidden="true">
        <span className={`glim-connection-mark${tile.wordmark ? ' glim-connection-mark--wordmark' : ''}`}>
          {tile.svg === undefined ? (mark as ReactNode) : <BrandMark svg={tile.svg} />}
        </span>
      </span>
      <div className="glim-connection-main">
        <div className="glim-connection-head">
          <span className="glim-connection-name">{name}</span>
          {(badges || badge) && (
            <span className="glim-connection-badges">
              {badges}
              {badge && <Badge tone={badge.tone}>{badge.label}</Badge>}
            </span>
          )}
          {control}
        </div>
        <div className="glim-connection-foot">
          <div className="glim-connection-about">
            {status && <p className="glim-connection-status">{status}</p>}
            {children}
          </div>
          {buttons.length > 0 && (
            <span ref={watchButtonRowFit} className="glim-connection-actions">
              {buttons.map((b) => {
                const ask = b.id === 'remove' ? (b.ask ?? removeAsk) : b.ask
                if (ask) {
                  return (
                    <AskButton
                      key={b.id}
                      {...ask}
                      label={b.label}
                      labelKey={b.labelKey}
                      glyph={b.glyph}
                      title={b.id === 'remove' ? (b.title ?? removeHint) : b.title}
                      disabled={b.disabled}
                      compact={b.compact || narrow}
                      data-connection={b.id}
                      {...b.attrs}
                      onConfirm={b.onClick}
                    />
                  )
                }
                const face = connectionTestFace(b)
                return (
                  <Button
                    key={b.id}
                    label={b.label}
                    labelKey={b.labelKey}
                    glyph={face.outcome === 'check' ? <IconCheck /> : face.outcome === 'cross' ? <IconClose /> : b.glyph}
                    tone={face.tone}
                    busy={b.busy}
                    title={b.title}
                    disabled={b.disabled}
                    compact={b.compact || narrow}
                    className={face.shake ? 'glim-shake' : undefined}
                    data-connection={b.id}
                    {...b.attrs}
                    onClick={b.onClick}
                  />
                )
              })}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
