import { useEffect, useRef, useState } from 'react'
import { copyText, qrCode, type TileMark } from '@glimstone/core'
import { CRYPTO_MARKS } from '@glimstone/core/cryptoMarks'

import { CryptoDonateDialog } from '../lib/glimstone/CryptoDonateDialog'
import { CRYPTO_COINS, type CryptoCoin, type CryptoNetwork } from '../lib/donate'
import { useT } from '../lib/i18n'

const MARKS: Record<string, TileMark | undefined> = CRYPTO_MARKS

/** The colours GlimStone's coin list lights a coin's tile up in, so the lit tile matches its mark. */
function coinTile(id: string): { color: string; ink: string } | undefined {
  const mark = MARKS[id]
  return mark?.tile && mark.ink ? { color: mark.tile, ink: mark.ink } : undefined
}

/**
 * GlimStone's QR code at almost twice its size, so a phone held up to the
 * screen reads it at once. It still shrinks with a narrow window.
 */
function AddressQr({ value }: { value: string }) {
  const code = qrCode(value)
  const side = code.size + 8
  return (
    <svg
      className="glim-give-qr h-auto w-60 max-w-full"
      aria-hidden="true"
      viewBox={`-4 -4 ${side} ${side}`}
      shapeRendering="crispEdges"
    >
      <rect x={-4} y={-4} width={side} height={side} fill="#ffffff" />
      <path d={code.path} fill="#161616" />
    </svg>
  )
}

/**
 * The crypto window's state: the picked coin and chain, Escape, focus and the
 * copied label. GlimStone's dialog owns the markup, the QR code and the coin
 * marks.
 */
export function CryptoDonate({ onClose }: { onClose: () => void }) {
  const { t } = useT()
  const [coin, setCoin] = useState<CryptoCoin>(CRYPTO_COINS[0]!)
  const [network, setNetwork] = useState<CryptoNetwork>(CRYPTO_COINS[0]!.networks[0]!)
  const [copied, setCopied] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    cardRef.current?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  // The copy label flips for a moment and goes back, like every copy control
  // in the app.
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(id)
  }, [copied])

  return (
    <CryptoDonateDialog
      coins={CRYPTO_COINS.map((c) => ({
        ...c,
        tile: coinTile(c.id),
        networks: c.networks.map((n) => ({ ...n, note: n.noteKey ? t(n.noteKey) : undefined })),
      }))}
      coin={coin}
      network={{ ...network, note: network.noteKey ? t(network.noteKey) : undefined }}
      onPick={(nextCoin, nextNetwork) => {
        setCoin(CRYPTO_COINS.find((c) => c.id === nextCoin.id) ?? CRYPTO_COINS[0]!)
        setNetwork(nextNetwork)
        setCopied(false)
      }}
      text={{
        title: t('about.cryptoTitle'),
        appeal: t('about.donateAppeal'),
        intro: t('about.cryptoIntro'),
        networks: t('about.cryptoNetworks'),
        copyLabel: copied ? t('common.copied') : t('common.copy'),
        closeLabel: t('common.close'),
      }}
      onCopy={(_, n) => {
        void copyText(n.address).then(setCopied)
      }}
      renderQr={(address) => <AddressQr value={address} />}
      onClose={onClose}
      ref={cardRef}
    />
  )
}
