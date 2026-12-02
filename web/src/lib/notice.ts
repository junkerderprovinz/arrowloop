// Which notices were closed in this browser. They stay out of the settings
// file: a new browser is a fresh look at the same instance, and a notice is
// worth reading there once more.

import { useSyncExternalStore } from 'react'

import { storageKey } from './storage'

// Where the browser refuses storage, a closed notice stays closed while the page is open.
const closedHere = new Set<string>()
const listeners = new Set<() => void>()

function prefix(): string {
  return storageKey('notice-')
}

function changed(): void {
  for (const listener of listeners) listener()
}

function storedIds(): string[] {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '')
    return keys.filter((key) => key.startsWith(prefix())).map((key) => key.slice(prefix().length))
  } catch {
    return []
  }
}

export function noticeClosed(id: string): boolean {
  if (closedHere.has(id)) return true
  try {
    return localStorage.getItem(prefix() + id) === '1'
  } catch {
    return false
  }
}

export function closeNotice(id: string): void {
  closedHere.add(id)
  try {
    localStorage.setItem(prefix() + id, '1')
  } catch {
    // The notice comes back with the next visit.
  }
  changed()
}

/** Brings back every closed notice, the ones on screen too. */
export function reopenNotices(): void {
  closedHere.clear()
  try {
    for (const id of storedIds()) localStorage.removeItem(prefix() + id)
  } catch {
    // A browser that refuses storage kept nothing to remove.
  }
  changed()
}

export function closedNoticeCount(): number {
  return new Set([...closedHere, ...storedIds()]).size
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useNoticeClosed(id: string): boolean {
  return useSyncExternalStore(subscribe, () => noticeClosed(id))
}

export function useClosedNoticeCount(): number {
  return useSyncExternalStore(subscribe, closedNoticeCount)
}
