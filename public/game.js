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
  const { width, height } = boardMetrics(radius);
  return {
    x: q * width * 0.75,
    y: (r + q / 2) * height,
  };
}

export function isInside(q, r, radius) {
  return Math.abs(q) <= radius && Math.abs(r) <= radius && Math.abs(q + r) <= radius;
}

export function rollTile(tiles, id, radius) {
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
      isInside(next.q, next.r, radius) &&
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

    if (!isInside(next.q, next.r, radius)) {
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
