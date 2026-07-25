import test from "node:test";
import assert from "node:assert/strict";

import {
  ARROW_ROTATIONS,
  DIRECTIONS,
  DIRECTION_COLORS,
  boardMetrics,
  boardPosition,
  findBoardHoles,
  fitBoardLayout,
  isBoardCell,
  levelOutcome,
  rollTile,
} from "./game.js";

const radiusTwoCells = [];
for (let q = -2; q <= 2; q += 1) {
  for (let r = -2; r <= 2; r += 1) {
    if (Math.abs(q + r) <= 2) radiusTwoCells.push({ q, r });
  }
}

test("recognizes cells in an explicit board shape", () => {
  assert.equal(isBoardCell(radiusTwoCells, 0, 0), true);
  assert.equal(isBoardCell(radiusTwoCells, 2, -2), true);
  assert.equal(isBoardCell(radiusTwoCells, 2, 1), false);
});

test("finds enclosed holes without marking an open board edge", () => {
  const cellsWithCenterHole = radiusTwoCells.filter(({ q, r }) => q !== 0 || r !== 0);
  const cellsWithOpenEdge = radiusTwoCells.filter(({ q, r }) => q !== 2 || r !== -2);

  assert.deepEqual(findBoardHoles(cellsWithCenterHole), [{ q: 0, r: 0 }]);
  assert.deepEqual(findBoardHoles(cellsWithOpenEdge), []);
});

test("rolls through open cells and exits the board in one action", () => {
  const result = rollTile([{ id: 1, q: 0, r: 0, direction: 0 }], 1, radiusTwoCells);
  assert.equal(result.moved, true);
  assert.equal(result.removed, true);
  assert.deepEqual(
    result.path.map(({ q, r }) => [q, r]),
    [
      [1, 0],
      [2, 0],
      [3, 0],
    ],
  );
  assert.deepEqual(result.tiles, []);
});

test("returns the complete path but keeps state unchanged after a collision", () => {
  const tiles = [
    { id: 1, q: 0, r: 0, direction: 0 },
    { id: 2, q: 2, r: 0, direction: 3 },
  ];
  const result = rollTile(tiles, 1, radiusTwoCells);
  assert.equal(result.moved, false);
  assert.equal(result.blocked, true);
  assert.deepEqual(result.path.map(({ q, r }) => [q, r]), [[1, 0]]);
  assert.deepEqual(result.collision, { q: 2, r: 0 });
  assert.equal(result.tiles, tiles);
});

test("detects an immediate collision without adding a path step", () => {
  const tiles = [
    { id: 1, q: 0, r: 0, direction: 0 },
    { id: 2, q: 1, r: 0, direction: 3 },
  ];
  const result = rollTile(tiles, 1, radiusTwoCells);
  assert.equal(result.blocked, true);
  assert.deepEqual(result.path, []);
});

test("accepts rapid launches when their click order clears the route", () => {
  const tiles = [
    { id: 1, q: 0, r: 0, direction: 0 },
    { id: 2, q: 1, r: 0, direction: 2 },
  ];

  assert.equal(rollTile(tiles, 1, radiusTwoCells).blocked, true);
  const firstLaunch = rollTile(tiles, 2, radiusTwoCells);
  const secondLaunch = rollTile(firstLaunch.tiles, 1, radiusTwoCells);

  assert.equal(firstLaunch.moved, true);
  assert.equal(secondLaunch.moved, true);
  assert.deepEqual(secondLaunch.tiles, []);
});

test("keeps the arrow direction unchanged across every step", () => {
  const result = rollTile(
    [{ id: 1, q: 0, r: 0, direction: 1 }],
    1,
    radiusTwoCells,
  );
  assert.equal(result.moved, true);
  assert.deepEqual(
    result.path.map(({ q, r, direction }) => [q, r, direction]),
    [
      [1, -1, 1],
      [2, -2, 1],
      [3, -3, 1],
    ],
  );
});

test("treats an internal hole as an exit", () => {
  const cellsWithHole = radiusTwoCells.filter(({ q, r }) => q !== 1 || r !== 0);
  const result = rollTile(
    [{ id: 1, q: 0, r: 0, direction: 0 }],
    1,
    cellsWithHole,
  );

  assert.equal(result.moved, true);
  assert.equal(result.path.length, 1);
  assert.equal(result.path[0].outside, true);
  assert.deepEqual([result.path[0].q, result.path[0].r], [1, 0]);
});

test("ends only after the last action and active animations settle", () => {
  assert.equal(levelOutcome(3, 0, 1), "playing");
  assert.equal(levelOutcome(3, 0, 0), "failed");
  assert.equal(levelOutcome(0, 0, 0), "cleared");
  assert.equal(levelOutcome(3, 1, 0), "playing");
});

test("maps arrow angles to the actual six movement directions", () => {
  assert.deepEqual(ARROW_ROTATIONS, [30, -30, -90, -150, 150, 90]);
  assert.deepEqual(
    DIRECTIONS.map(([q, r]) => boardPosition(q, r)),
    [
      { x: 78, y: 45 },
      { x: 78, y: -45 },
      { x: 0, y: -90 },
      { x: -78, y: -45 },
      { x: -78, y: 45 },
      { x: 0, y: 90 },
    ],
  );
});

test("scales larger boards while keeping their hexagonal proportions", () => {
  assert.deepEqual(boardMetrics(2), { width: 104, height: 90 });
  assert.deepEqual(boardMetrics(3), { width: 82, height: 71 });
  assert.deepEqual(boardMetrics(4), { width: 67, height: 58 });
  assert.deepEqual(boardPosition(1, 0, 4), { x: 50.25, y: 29 });

  const layout = fitBoardLayout(radiusTwoCells, 320, 260);
  assert.ok(layout.boardWidth <= 320);
  assert.ok(layout.boardHeight <= 260);
  assert.equal(Math.round((layout.width * 90) / 104), Math.round(layout.height));
});

test("assigns exactly one unique color to each direction", () => {
  assert.equal(DIRECTION_COLORS.length, DIRECTIONS.length);
  assert.equal(new Set(DIRECTION_COLORS.map(({ face }) => face)).size, DIRECTIONS.length);
  assert.deepEqual(
    DIRECTION_COLORS.map(({ face }) => face),
    ["#58d6ad", "#62baf2", "#ff7195", "#b77ae3", "#ff9877", "#ffd255"],
  );
});
