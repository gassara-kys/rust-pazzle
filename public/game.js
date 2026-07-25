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
  { face: "#58d6ad", shadow: "#30b98e" },
  { face: "#62baf2", shadow: "#3b95d2" },
  { face: "#ff7195", shadow: "#dc4d72" },
  { face: "#b77ae3", shadow: "#9257bd" },
  { face: "#ff9877", shadow: "#db7354" },
  { face: "#ffd255", shadow: "#e4af2f" },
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
  const safeWidth = maxX - minX + base.width * 1.45;
  const safeHeight = maxY - minY + base.height * 1.45;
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
    boardWidth: scaledMaxX - scaledMinX + width * 1.45,
    boardHeight: scaledMaxY - scaledMinY + height * 1.45,
  };
}

export function isBoardCell(cells, q, r) {
  return cells.some((cell) => cell.q === q && cell.r === r);
}

export function findBoardHoles(cells) {
  if (cells.length === 0) return [];

  const occupiedCells = new Set(cells.map(({ q, r }) => `${q}:${r}`));
  const minQ = Math.min(...cells.map(({ q }) => q)) - 1;
  const maxQ = Math.max(...cells.map(({ q }) => q)) + 1;
  const minR = Math.min(...cells.map(({ r }) => r)) - 1;
  const maxR = Math.max(...cells.map(({ r }) => r)) + 1;
  const outsideCells = new Set();
  const queue = [];

  function enqueue(q, r) {
    const key = `${q}:${r}`;
    if (
      q < minQ ||
      q > maxQ ||
      r < minR ||
      r > maxR ||
      occupiedCells.has(key) ||
      outsideCells.has(key)
    ) {
      return;
    }
    outsideCells.add(key);
    queue.push({ q, r });
  }

  for (let q = minQ; q <= maxQ; q += 1) {
    enqueue(q, minR);
    enqueue(q, maxR);
  }
  for (let r = minR + 1; r < maxR; r += 1) {
    enqueue(minQ, r);
    enqueue(maxQ, r);
  }

  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    DIRECTIONS.forEach(([dq, dr]) => enqueue(current.q + dq, current.r + dr));
  }

  const holes = [];
  for (let q = minQ + 1; q < maxQ; q += 1) {
    for (let r = minR + 1; r < maxR; r += 1) {
      const key = `${q}:${r}`;
      if (!occupiedCells.has(key) && !outsideCells.has(key)) {
        holes.push({ q, r });
      }
    }
  }
  return holes;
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
