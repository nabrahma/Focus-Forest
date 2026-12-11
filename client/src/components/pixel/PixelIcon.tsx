/**
 * Pixel icon set — 12×12 grids drawn as SVG rects in currentColor, so they stay
 * crisp at any integer scale and recolour with text colour.
 * '#' = filled pixel. Keep every icon on the same 12×12 grid and 1px stroke.
 */
const ICONS = {
  timer: [
    '....####....',
    '.....##.....',
    '...######...',
    '..##....##..',
    '.##..#...##.',
    '.#...#....#.',
    '.#...###..#.',
    '.#........#.',
    '.##......##.',
    '..##....##..',
    '...######...',
    '............',
  ],
  tree: [
    '....####....',
    '..##....##..',
    '.#........#.',
    '#..........#',
    '#..........#',
    '.#........#.',
    '..###..###..',
    '....#..#....',
    '....#..#....',
    '....#..#....',
    '..###..###..',
    '............',
  ],
  trophy: [
    '.##########.',
    '##.#....#.##',
    '#..#....#..#',
    '.#.#....#.#.',
    '..##....##..',
    '...##..##...',
    '....#..#....',
    '....#..#....',
    '...##..##...',
    '..#......#..',
    '..########..',
    '............',
  ],
  user: [
    '....####....',
    '...#....#...',
    '...#....#...',
    '...#....#...',
    '....####....',
    '............',
    '..########..',
    '.#........#.',
    '#..........#',
    '#..........#',
    '############',
    '............',
  ],
  flame: [
    '.....#......',
    '.....##.....',
    '....###.....',
    '....####.#..',
    '...#######..',
    '..########..',
    '..###.####..',
    '.###...####.',
    '.###...####.',
    '.####.#####.',
    '..########..',
    '...######...',
  ],
  sparkle: [
    '............',
    '.....##.....',
    '.....##.....',
    '....####....',
    '..########..',
    '..########..',
    '....####....',
    '.....##.....',
    '.....##.....',
    '............',
    '............',
    '............',
  ],
  play: [
    '...#........',
    '...##.......',
    '...###......',
    '...####.....',
    '...#####....',
    '...######...',
    '...######...',
    '...#####....',
    '...####.....',
    '...###......',
    '...##.......',
    '...#........',
  ],
  check: [
    '............',
    '............',
    '..........##',
    '.........##.',
    '........##..',
    '.......##...',
    '##....##....',
    '.##..##.....',
    '..####......',
    '...##.......',
    '............',
    '............',
  ],
  crown: [
    '............',
    '............',
    '#....##....#',
    '##...##...##',
    '###.####.###',
    '############',
    '############',
    '.##########.',
    '............',
    '.##########.',
    '............',
    '............',
  ],
  leaf: [
    '.......#####',
    '.....##....#',
    '....#.....#.',
    '...#.....##.',
    '..#.....#.#.',
    '..#....#..#.',
    '.#....#..#..',
    '.#...#..##..',
    '.#..#.##....',
    '.###.##.....',
    '.#####......',
    '#...........',
  ],
} as const;

export type PixelIconName = keyof typeof ICONS;

/** Merge horizontal runs into one rect each — far fewer DOM nodes. */
function runs(rows: readonly string[]) {
  const rects: { x: number; y: number; w: number }[] = [];
  rows.forEach((row, y) => {
    let start = -1;
    for (let x = 0; x <= row.length; x++) {
      const on = row[x] === '#';
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        rects.push({ x: start, y, w: x - start });
        start = -1;
      }
    }
  });
  return rects;
}

const CACHE = new Map<PixelIconName, ReturnType<typeof runs>>();

export default function PixelIcon({
  name,
  scale = 2,
  className,
  title,
}: {
  name: PixelIconName;
  /** Whole-number multiple of the 12px grid: 1 = 12px, 2 = 24px … */
  scale?: number;
  className?: string;
  title?: string;
}) {
  let rects = CACHE.get(name);
  if (!rects) {
    rects = runs(ICONS[name]);
    CACHE.set(name, rects);
  }
  const size = 12 * scale;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      fill="currentColor"
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} />
      ))}
    </svg>
  );
}
