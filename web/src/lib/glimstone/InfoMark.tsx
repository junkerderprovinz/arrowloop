/** The drawing of the "(i)", for the places that open a bubble at it. */
export function InfoMark() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true">
      <path className="glim-glyph-filled" fill="currentColor" fillRule="evenodd" d="M0 0h16v16H0ZM8 3.5a1 1 0 1 0 0 2a1 1 0 1 0 0-2ZM7.2 7.6a.8.8 0 0 1 1.6 0v3.4a.8.8 0 0 1-1.6 0Z" />
      <g className="glim-glyph-line">
        <circle cx="8" cy="4.6" r="0.9" fill="currentColor" />
        <path d="M8 7v4.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      </g>
    </svg>
  );
}
