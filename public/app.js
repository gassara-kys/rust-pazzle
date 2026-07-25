import {
  ARROW_ROTATIONS,
  DIRECTION_COLORS,
  boardPosition,
  findBoardHoles,
  fitBoardLayout,
  levelOutcome,
  rollTile,
} from "./game.js?v=3";
import { createSoundPlayer } from "./sound.js";

const screens = {
  title: document.querySelector("#title-screen"),
  stages: document.querySelector("#stage-screen"),
  puzzle: document.querySelector("#puzzle-screen"),
};
const board = document.querySelector("#board");
const boardFrame = document.querySelector(".board-frame");
const loading = document.querySelector("#loading");
const complete = document.querySelector("#complete");
const gameOver = document.querySelector("#game-over");
const message = document.querySelector("#message");
const stageGrid = document.querySelector("#stage-grid");
const levelNumber = document.querySelector("#level-number");
const levelTitle = document.querySelector("#level-title");
const tileCount = document.querySelector("#tile-count");
const moveCount = document.querySelector("#move-count");
const moveLimit = document.querySelector("#move-limit");
const bestScore = document.querySelector("#best-score");
const completeScore = document.querySelector("#complete-score");
const undoButton = document.querySelector("#undo");
const resetButton = document.querySelector("#reset");
const soundButton = document.querySelector("#sound-toggle");

const STEP_MS = matchMedia("(prefers-reduced-motion: reduce)").matches ? 10 : 285;
const TOTAL_LEVELS = 20;
const sound = createSoundPlayer();
const puzzleCatalog = fetch("/puzzles.json?v=2").then((response) => {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
});

let level = 1;
let puzzle;
let tiles = [];
let moves = 0;
let history = [];
let loadingLevel = false;
let gameEnded = false;
let boardLayout;
const animatingTiles = new Set();

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function showScreen(name) {
  Object.entries(screens).forEach(([key, screen]) => {
    screen.hidden = key !== name;
    screen.classList.remove("is-entering");
  });
  const active = screens[name];
  active.classList.add("is-entering");
  document.body.classList.toggle("is-playing", name === "puzzle");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (name === "stages") renderStages();
  location.hash = name === "puzzle" ? `play-${level}` : name;
}

function bestFor(stage) {
  return localStorage.getItem(`hex-drift-best-${stage}`);
}

function renderStages() {
  stageGrid.replaceChildren();
  let cleared = 0;

  for (let stage = 1; stage <= TOTAL_LEVELS; stage += 1) {
    const best = bestFor(stage);
    if (best) cleared += 1;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `stage-button${best ? " is-cleared" : ""}`;
    button.setAttribute("aria-label", `ステージ ${stage}${best ? `、${best}手でクリア済み` : ""}`);
    button.innerHTML = `
      <strong>${String(stage).padStart(2, "0")}</strong>
      <small>${best ? `BEST ${best}` : "PLAY"}</small>
      ${best ? '<span class="stage-check" aria-hidden="true">✓</span>' : ""}
    `;
    button.addEventListener("click", () => loadLevel(stage));
    stageGrid.append(button);
  }

  document.querySelector("#clear-count").textContent = cleared;
}

function renderBoard() {
  board.replaceChildren();
  boardLayout = fitBoardLayout(
    puzzle.cells,
    Math.max(280, boardFrame.clientWidth - 16),
    Math.max(220, boardFrame.clientHeight - 16),
  );
  const { width, height } = boardLayout;
  board.style.setProperty("--hex-width", `${width}px`);
  board.style.setProperty("--hex-height", `${height}px`);
  board.style.setProperty("--tile-depth", `${Math.max(5, Math.round(width * 0.085))}px`);
  board.style.setProperty("--arrow-size", `${Math.round(width * 0.39)}px`);
  board.style.width = `${boardLayout.boardWidth}px`;
  board.style.height = `${boardLayout.boardHeight}px`;

  findBoardHoles(puzzle.cells).forEach(({ q, r }) => {
    const hole = document.createElement("span");
    const { x, y } = boardPosition(q, r, boardLayout);
    hole.className = "board-hole";
    hole.setAttribute("aria-hidden", "true");
    hole.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    board.append(hole);
  });

  puzzle.cells.forEach(({ q, r }) => {
    const cell = document.createElement("span");
    const { x, y } = boardPosition(q, r, boardLayout);
    cell.className = "cell";
    cell.dataset.q = q;
    cell.dataset.r = r;
    cell.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    board.append(cell);
  });

  tiles.forEach((tile) => {
    const button = document.createElement("button");
    const { x, y } = boardPosition(tile.q, tile.r, boardLayout);
    button.type = "button";
    const colors = DIRECTION_COLORS[tile.direction];
    button.className = `tile direction-${tile.direction}`;
    button.dataset.id = tile.id;
    button.dataset.q = tile.q;
    button.dataset.r = tile.r;
    button.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    button.style.setProperty("--arrow", `${ARROW_ROTATIONS[tile.direction]}deg`);
    button.style.setProperty("--tile-color", colors.face);
    button.style.setProperty("--tile-shadow", colors.shadow);
    button.setAttribute(
      "aria-label",
      `矢印方向へまっすぐ進むタイル ${tile.id + 1} を転がす`,
    );
    const face = '<span class="tile-arrow" aria-hidden="true"></span>';
    button.innerHTML = `
      <span class="tile-roller" aria-hidden="true">
        <span class="tile-face tile-face-front">${face}</span>
        <span class="tile-face tile-face-back">${face}</span>
      </span>
      <span class="tile-spark" aria-hidden="true">✦</span>
      <span class="tile-ng" aria-hidden="true">ぽよん!</span>
    `;
    button.disabled = false;
    button.addEventListener("click", () => play(tile.id, button));
    board.append(button);
  });

  tileCount.textContent = String(tiles.length).padStart(2, "0");
  updateRemainingActions();
  updateControls();
}

function updateRemainingActions() {
  moveCount.textContent = Math.max(0, puzzle.moveLimit - moves);
  moveLimit.textContent = " 回";
}

function updateControls() {
  const isAnimating = animatingTiles.size > 0;
  const noActionsLeft = moves >= puzzle.moveLimit;
  undoButton.disabled = isAnimating || gameEnded || history.length === 0 || tiles.length === 0;
  resetButton.disabled = isAnimating;
  board.setAttribute("aria-busy", String(isAnimating));
  board.setAttribute("aria-disabled", String(gameEnded || noActionsLeft));

  board.querySelectorAll(".tile").forEach((tile) => {
    const id = Number.parseInt(tile.dataset.id, 10);
    const isOnBoard = tiles.some((candidate) => candidate.id === id);
    tile.disabled =
      gameEnded || noActionsLeft || animatingTiles.has(id) || !isOnBoard;
  });
}

function setTileAnimating(id, value) {
  if (value) {
    animatingTiles.add(id);
  } else {
    animatingTiles.delete(id);
  }
  updateControls();
}

function tileTransform(state) {
  const { x, y } = boardPosition(state.q, state.r, boardLayout);
  return `translate3d(${x}px, ${y}px, 0)`;
}

function rollerTransform(turn, axis) {
  return `translateZ(20px) rotate3d(${axis.x}, ${axis.y}, 0, ${turn * 180}deg)`;
}

function rollingKeyframes(turns, axis) {
  const segments = turns.length - 1;
  const frames = [{ transform: rollerTransform(turns[0], axis), offset: 0 }];

  for (let index = 1; index < turns.length; index += 1) {
    const previous = turns[index - 1];
    const current = turns[index];
    const midpoint = previous + (current - previous) / 2;
    frames.push({
      transform:
        `translateZ(38px) translateY(-8px) scale(1.025) ` +
        `rotate3d(${axis.x}, ${axis.y}, 0, ${midpoint * 180}deg)`,
      offset: (index - 0.5) / segments,
      easing: "cubic-bezier(0.37, 0, 0.63, 1)",
    });
    frames.push({
      transform: rollerTransform(current, axis),
      offset: index / segments,
      easing: "cubic-bezier(0.37, 0, 0.63, 1)",
    });
  }

  return frames;
}

async function animatePath(element, path, initialTurn, turnStep) {
  if (path.length === 0) {
    return initialTurn;
  }

  const roller = element.querySelector(".tile-roller");
  const spark = element.querySelector(".tile-spark");
  const turns = [initialTurn];
  for (let index = 0; index < path.length; index += 1) {
    const nextTurn =
      turnStep > 0 ? turns.at(-1) + turnStep : Math.max(0, turns.at(-1) + turnStep);
    turns.push(nextTurn);
  }

  const finalState = path.at(-1);
  const finalTurn = turns.at(-1);
  const duration = STEP_MS * path.length;
  const startState = {
    q: Number.parseInt(element.dataset.q, 10),
    r: Number.parseInt(element.dataset.r, 10),
  };
  const startPosition = boardPosition(startState.q, startState.r, puzzle.radius);
  const nextPosition = boardPosition(path[0].q, path[0].r, puzzle.radius);
  const deltaX = nextPosition.x - startPosition.x;
  const deltaY = nextPosition.y - startPosition.y;
  const distance = Math.hypot(deltaX, deltaY) || 1;
  const rollAxis = {
    x: deltaY / distance,
    y: -deltaX / distance,
  };
  const movementFrames = [
    { transform: element.style.transform },
    ...path.map((state) => ({
      transform: tileTransform(state),
      easing: "linear",
    })),
  ];
  const rollingFrames = rollingKeyframes(turns, rollAxis);

  element.style.transform = tileTransform(finalState);
  element.dataset.q = finalState.q;
  element.dataset.r = finalState.r;
  element.style.setProperty("--roll", `${finalTurn * 180}deg`);
  element.style.setProperty("--arrow", `${ARROW_ROTATIONS[finalState.direction]}deg`);
  element.classList.add("is-rolling");

  const animations = [
    element.animate(movementFrames, {
      duration,
      easing: "linear",
    }),
    roller.animate(rollingFrames, {
      duration,
      easing: "linear",
    }),
  ];

  path.forEach((_, index) => {
    window.setTimeout(() => sound.roll(index), index * STEP_MS);
    animations.push(
      spark.animate(
        [
          { opacity: 0, transform: "translate(0, 0) scale(0.7)" },
          { opacity: 1, transform: "translate(5px, -7px) rotate(20deg) scale(1.25)" },
          { opacity: 0, transform: "translate(10px, -13px) rotate(45deg) scale(0.7)" },
        ],
        {
          delay: index * STEP_MS,
          duration: STEP_MS,
          easing: "ease-out",
        },
      ),
    );
  });

  await Promise.allSettled(animations.map((animation) => animation.finished));
  element.classList.remove("is-rolling");
  return finalTurn;
}

function animateForward(element, path, initialTurn = 0) {
  return animatePath(element, path, initialTurn, 1);
}

async function animateRejected(element, result, original, turn) {
  const endpoint = result.path.at(-1) ?? original;

  if (result.collision) {
    const from = boardPosition(endpoint.q, endpoint.r, boardLayout);
    const to = boardPosition(result.collision.q, result.collision.r, boardLayout);
    const bumpX = from.x + (to.x - from.x) * 0.24;
    const bumpY = from.y + (to.y - from.y) * 0.24;
    element.style.transform = `translate3d(${bumpX}px, ${bumpY}px, 0)`;
  }

  element.classList.add("is-rejected");
  sound.blocked();
  message.classList.add("is-error");
  message.textContent = result.looped
    ? "あれれ、ぐるぐる迷子！ 元の場所へ戻ります。"
    : "ごっつん！ ほかのタイルがいるので戻ります。";
  await delay(Math.max(STEP_MS, 430));
  element.classList.remove("is-rejected");

  const returnPath = [...result.path.slice(0, -1).reverse(), original];
  await animatePath(element, returnPath, turn, -1);
}

async function play(id, element) {
  if (gameEnded || moves >= puzzle.moveLimit || animatingTiles.has(id) || tiles.length === 0) {
    return;
  }

  const originalTiles = structuredClone(tiles);
  const original = originalTiles.find((tile) => tile.id === id);
  const result = rollTile(tiles, id, puzzle.cells);
  if (!original) return;

  moves += 1;
  setTileAnimating(id, true);
  updateRemainingActions();
  message.classList.remove("is-error");
  message.textContent = result.moved ? "いい順番！ つづけて流せます。" : "ころころころ…";

  if (result.moved) {
    history.push({ tiles: originalTiles });
    tiles = result.tiles;
    tileCount.textContent = String(tiles.length).padStart(2, "0");
    updateControls();
  }

  const turn = await animateForward(element, result.path);

  if (!result.moved) {
    await animateRejected(element, result, original, turn);
    setTileAnimating(id, false);
    settleLevel();
    return;
  }

  element.classList.add("is-exiting");
  sound.exit();
  await delay(STEP_MS);
  element.remove();
  setTileAnimating(id, false);
  settleLevel();
}

function settleLevel() {
  if (gameEnded) return;
  const outcome = levelOutcome(
    tiles.length,
    puzzle.moveLimit - moves,
    animatingTiles.size,
  );
  if (outcome === "cleared") {
    finishLevel();
  } else if (outcome === "failed") {
    finishGameOver();
  } else if (animatingTiles.size === 0) {
    message.textContent = "いい順番！ つぎも流してみよう。";
  }
}

function finishLevel() {
  gameEnded = true;
  const key = `hex-drift-best-${level}`;
  const previous = Number.parseInt(localStorage.getItem(key) ?? "0", 10);
  if (previous === 0 || moves < previous) {
    localStorage.setItem(key, String(moves));
  }
  completeScore.textContent =
    moves <= puzzle.moveLimit
      ? `${moves}アクションで、すっきりクリア！`
      : `${moves}アクションでクリア。次は${puzzle.moveLimit}を目指そう！`;
  complete.hidden = false;
  sound.clear();
  updateBest();
  updateControls();
}

function finishGameOver() {
  gameEnded = true;
  gameOver.hidden = false;
  message.classList.add("is-error");
  message.textContent = "アクションを使い切りました。順番を変えてもう一度！";
  sound.blocked();
  updateControls();
}

function updateSoundButton() {
  soundButton.textContent = sound.enabled ? "♪" : "×";
  soundButton.setAttribute("aria-label", sound.enabled ? "効果音をオフにする" : "効果音をオンにする");
  soundButton.setAttribute("aria-pressed", String(sound.enabled));
}

function updateBest() {
  bestScore.textContent = bestFor(level) ?? "—";
}

async function loadLevel(nextLevel) {
  if (animatingTiles.size > 0 || loadingLevel) return;
  loadingLevel = true;
  level = ((nextLevel - 1 + TOTAL_LEVELS) % TOTAL_LEVELS) + 1;
  showScreen("puzzle");
  loading.hidden = false;
  complete.hidden = true;
  gameOver.hidden = true;
  history = [];
  moves = 0;
  gameEnded = false;

  try {
    const puzzles = await puzzleCatalog;
    puzzle = puzzles.find((candidate) => candidate.level === level);
    if (!puzzle) throw new Error(`puzzle ${level} is missing`);
    tiles = structuredClone(puzzle.tiles);
    levelNumber.textContent = String(level).padStart(2, "0");
    levelTitle.textContent = puzzle.title;
    updateBest();
    renderBoard();
    message.classList.remove("is-error");
    message.textContent = "タイルをタップしてみよう！";
  } catch (error) {
    console.error(error);
    message.classList.add("is-error");
    message.textContent = "ステージを読み込めませんでした。";
  } finally {
    loading.hidden = true;
    loadingLevel = false;
  }
}

function routeFromHash() {
  const route = location.hash.replace("#", "");
  const routeLevel = Number.parseInt(route.replace("play-", ""), 10);

  if (route === "stages") {
    if (screens.stages.hidden) showScreen("stages");
    return;
  }
  if (route.startsWith("play-") && Number.isFinite(routeLevel)) {
    if (screens.puzzle.hidden || level !== routeLevel || (!puzzle && !loadingLevel)) {
      loadLevel(routeLevel);
    }
    return;
  }
  if (screens.title.hidden) showScreen("title");
}

document.querySelector("#start-game").addEventListener("click", () => showScreen("stages"));
document.querySelectorAll('[data-go="title"]').forEach((button) => {
  button.addEventListener("click", () => showScreen("title"));
});
document.querySelectorAll('[data-go="stages"]').forEach((button) => {
  button.addEventListener("click", () => showScreen("stages"));
});
document.querySelector("#stage-list").addEventListener("click", () => showScreen("stages"));
document.querySelector("#next-level").addEventListener("click", () => loadLevel(level + 1));
soundButton.addEventListener("click", () => {
  sound.toggle();
  updateSoundButton();
});

resetButton.addEventListener("click", () => {
  if (animatingTiles.size > 0 || !puzzle) return;
  tiles = structuredClone(puzzle.tiles);
  moves = 0;
  history = [];
  complete.hidden = true;
  gameOver.hidden = true;
  gameEnded = false;
  message.classList.remove("is-error");
  message.textContent = "最初の並びに戻しました。";
  renderBoard();
});

document.querySelector("#retry-level").addEventListener("click", () => {
  if (animatingTiles.size === 0) loadLevel(level);
});

undoButton.addEventListener("click", () => {
  if (animatingTiles.size > 0) return;
  const previous = history.pop();
  if (!previous) return;
  tiles = previous.tiles;
  moves = Math.max(0, moves - 1);
  message.classList.remove("is-error");
  message.textContent = "ひとつ前に戻しました。";
  renderBoard();
});

window.addEventListener("hashchange", routeFromHash);
window.addEventListener("resize", () => {
  if (puzzle && animatingTiles.size === 0 && !screens.puzzle.hidden) renderBoard();
});
updateSoundButton();
routeFromHash();
