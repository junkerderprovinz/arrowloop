// Whether speeds are shown in bytes or in bits. Like the language, the choice
// belongs to the person at this browser.

import type { SpeedUnit } from '@glimstone/core'
import { useSyncExternalStore } from 'react'

const KEY = 'arrowloop.speedUnit'

function read(): SpeedUnit {
  try {
    return localStorage.getItem(KEY) === 'bits' ? 'bits' : 'bytes'
  } catch {
    return 'bytes'
  }
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function setSpeedUnit(unit: SpeedUnit) {
  try {
    localStorage.setItem(KEY, unit)
  } catch {
    return
  }
  for (const listener of listeners) listener()
}

export function useSpeedUnit(): SpeedUnit {
  return useSyncExternalStore(subscribe, read)
}
