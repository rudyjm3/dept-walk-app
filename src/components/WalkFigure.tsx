/** The little person who walks the aisles, drawn around 0,0. */
export function WalkFigure() {
  return (
    <g className="walk-step">
      <circle r="13" fill="#1a56c4" stroke="#fff" strokeWidth="2.5" />
      <circle cy="-3.6" r="3.9" fill="#fff" />
      <path d="M-7.2 7.4C-6.4 2.6 -3.6 1.6 0 1.6S6.4 2.6 7.2 7.4A10.4 10.4 0 0 1 -7.2 7.4Z" fill="#fff" />
    </g>
  );
}
