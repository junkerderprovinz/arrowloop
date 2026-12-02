// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'

import { closedNoticeCount, closeNotice, noticeClosed, reopenNotices } from './notice'

afterEach(() => {
  reopenNotices()
  localStorage.clear()
})

describe('closed notices', () => {
  it('keeps a closed notice closed after the page reloads', () => {
    closeNotice('paired-no-files')
    expect(localStorage.getItem('glim-notice-paired-no-files')).toBe('1')
    expect(noticeClosed('paired-no-files')).toBe(true)
    expect(noticeClosed('another')).toBe(false)
  })

  it('counts the closed notices and brings every one back', () => {
    closeNotice('a')
    closeNotice('b')
    localStorage.setItem('glim-labels-buttons', 'text')
    expect(closedNoticeCount()).toBe(2)

    reopenNotices()
    expect(closedNoticeCount()).toBe(0)
    expect(noticeClosed('a')).toBe(false)
    expect(localStorage.getItem('glim-labels-buttons')).toBe('text')
  })
})
