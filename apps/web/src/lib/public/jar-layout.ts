/** One ball inside the jar body, in % of the (square) body. */
export interface JarBall {
  /** Diameter, % of the body side. */
  size: number;
  left: number;
  bottom: number;
}

/** Share of the body height the pile may fill (the rounded top stays free to shake). */
const MAX_FILL = 82;
/** Horizontal room: a little margin on both sides of the glass. */
const INNER_WIDTH = 96;
const MARGIN = 2;
/** Hexagonal packing: each row sits in the gaps of the one below. */
const ROW_STEP = 0.88;

/**
 * Stacks `count` balls from the bottom of a square jar body, as big as possible while
 * every ball fits (more athletes → smaller balls). Odd rows shift half a ball.
 */
export function jarLayout(count: number): JarBall[] {
  if (count <= 0) return [];
  let cols = 1;
  let size = INNER_WIDTH / 1.5;
  for (; cols < 200; cols++) {
    size = INNER_WIDTH / (cols + 0.5);
    const rows = Math.ceil(count / cols);
    if (size + (rows - 1) * size * ROW_STEP <= MAX_FILL) break;
  }
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    return {
      size,
      left: MARGIN + col * size + (row % 2 ? size / 2 : 0),
      bottom: 1 + row * size * ROW_STEP,
    };
  });
}
