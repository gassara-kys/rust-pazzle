export const DIRECTIONS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

// The flat-top board has two vertical and four diagonal screen directions.
export const ARROW_ROTATIONS = [30, -30, -90, -150, 150, 90];

// Colors follow the reference: down-right, up-right, up, up-left, down-left, down.
export const DIRECTION_COLORS = [
  { face: "#35cf6d", shadow: "#17a94e" },
  { face: "#3688f4", shadow: "#1765ca" },
  { face: "#ff4059", shadow: "#d21f3e" },
  { face: "#9652ed", shadow: "#702ec5" },
  { face: "#ff9634", shadow: "#d97012" },
  { face: "#ffc735", shadow: "#dda00d" },
];

export function boardMetrics(radius = 2) {
  const width = radius <= 2 ? 104 : radius === 3 ? 82 : 67;
  return {
    width,
    height: Math.round((width * 90) / 104),
  };
}

export function boardPosition(q, r, radius = 2) {
  const layout = typeof radius === "number" ? boardMetrics(radius) : radius;
  const { width, height } = layout;
  return {
    x: q * width * 0.75 - (layout.centerX ?? 0),
    y: (r + q / 2) * height - (layout.centerY ?? 0),
  };
}

export function fitBoardLayout(cells, availableWidth, availableHeight) {
  const base = boardMetrics(2);
  const points = cells.map(({ q, r }) => boardPosition(q, r, base));
  const minX = Math.min(...points.map(({ x }) => x));
  const maxX = Math.max(...points.map(({ x }) => x));
  const minY = Math.min(...points.map(({ y }) => y));
  const maxY = Math.max(...points.map(({ y }) => y));
  const safeWidth = maxX - minX + base.width * 3;
  const safeHeight = maxY - minY + base.height * 3;
  const scale = Math.min(1, availableWidth / safeWidth, availableHeight / safeHeight);
  const width = base.width * scale;
  const height = base.height * scale;
  const scaledPoints = cells.map(({ q, r }) => ({
    x: q * width * 0.75,
    y: (r + q / 2) * height,
  }));
  const scaledMinX = Math.min(...scaledPoints.map(({ x }) => x));
  const scaledMaxX = Math.max(...scaledPoints.map(({ x }) => x));
  const scaledMinY = Math.min(...scaledPoints.map(({ y }) => y));
  const scaledMaxY = Math.max(...scaledPoints.map(({ y }) => y));

  return {
    width,
    height,
    centerX: (scaledMinX + scaledMaxX) / 2,
    centerY: (scaledMinY + scaledMaxY) / 2,
    boardWidth: scaledMaxX - scaledMinX + width * 3,
    boardHeight: scaledMaxY - scaledMinY + height * 3,
  };
}

export function isBoardCell(cells, q, r) {
  return cells.some((cell) => cell.q === q && cell.r === r);
}

export function levelOutcome(tileCount, remainingActions, animatingCount) {
  if (animatingCount > 0) return "playing";
  if (tileCount === 0) return "cleared";
  if (remainingActions <= 0) return "failed";
  return "playing";
}

export function rollTile(tiles, id, cells) {
  const index = tiles.findIndex((tile) => tile.id === id);
  if (index === -1) {
    return { moved: false, path: [], tiles };
  }

  const moving = { ...tiles[index] };
  const path = [];
  const visited = new Set([`${moving.q}:${moving.r}:${moving.direction}`]);

  while (true) {
    const [dq, dr] = DIRECTIONS[moving.direction];
    const next = { q: moving.q + dq, r: moving.r + dr };

    if (
      isBoardCell(cells, next.q, next.r) &&
      tiles.some(
        (candidate) =>
          candidate.id !== id && candidate.q === next.q && candidate.r === next.r,
      )
    ) {
      return {
        moved: false,
        blocked: true,
        collision: next,
        path,
        tiles,
      };
    }

    moving.q = next.q;
    moving.r = next.r;

    if (!isBoardCell(cells, next.q, next.r)) {
      path.push({ ...moving, outside: true });
      return {
        moved: true,
        removed: true,
        path,
        tiles: tiles.filter((tile) => tile.id !== id),
      };
    }

    path.push({ ...moving });

    const state = `${moving.q}:${moving.r}:${moving.direction}`;
    if (visited.has(state)) {
      return {
        moved: false,
        looped: true,
        path,
        tiles,
      };
    }
    visited.add(state);
  }
}
