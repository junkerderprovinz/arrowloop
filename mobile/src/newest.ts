/**
 * Numbers a screen's reads. Each read gets a check that says whether it is
 * still the newest, so an answer that comes back after a newer read was asked
 * is dropped rather than shown over it.
 */
export function newestRead(): () => () => boolean {
  let asked = 0;
  return () => {
    const mine = ++asked;
    return () => mine === asked;
  };
}
