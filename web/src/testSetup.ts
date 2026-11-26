// What jsdom leaves out and GlimStone's parts call: the animations a closing
// window waits for, the size of what a select lays out and the scroll of an
// open list.
if (typeof Element !== 'undefined') {
  Element.prototype.getAnimations ??= () => []
  Element.prototype.scrollTo ??= () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
