import React, { useEffect, useRef, useState, useMemo } from "react";

const COLS = 10;
const ROWS = 20;
const BLOCK = 30; // canvas pixel size per cell
const PREVIEW_BLOCK = 18;

const SHAPES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};

const COLORS = {
  I: "#00BCD4",
  J: "#3F51B5",
  L: "#FF9800",
  O: "#FFC107",
  S: "#4CAF50",
  T: "#9C27B0",
  Z: "#F44336",
  X: "#374151", // board blocks
};

function rotateMatrix(mat) {
  const rows = mat.length;
  const cols = mat[0].length;
  const res = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      res[c][rows - 1 - r] = mat[r][c];
    }
  }
  return res;
}

function rotationsOf(shape) {
  const r0 = shape;
  const r1 = rotateMatrix(r0);
  const r2 = rotateMatrix(r1);
  const r3 = rotateMatrix(r2);
  return [r0, r1, r2, r3];
}

const ROTATIONS = Object.fromEntries(
  Object.entries(SHAPES).map(([k, v]) => [k, rotationsOf(v)])
);

function getBagRNG() {
  let bag = [];
  const types = Object.keys(SHAPES);
  return () => {
    if (bag.length === 0) bag = [...types].sort(() => Math.random() - 0.5);
    return bag.pop();
  };
}

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function collide(board, piece, pos) {
  const { shape } = piece;
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[0].length; c++) {
      if (!shape[r][c]) continue;
      const br = r + pos.y;
      const bc = c + pos.x;
      if (bc < 0 || bc >= COLS || br >= ROWS) return true;
      if (br >= 0 && board[br][bc]) return true;
    }
  }
  return false;
}

function merge(board, piece, pos, type) {
  const newBoard = board.map((row) => row.slice());
  for (let r = 0; r < piece.shape.length; r++) {
    for (let c = 0; c < piece.shape[0].length; c++) {
      if (piece.shape[r][c]) {
        const br = r + pos.y;
        const bc = c + pos.x;
        if (br >= 0 && br < ROWS && bc >= 0 && bc < COLS) {
          newBoard[br][bc] = type;
        }
      }
    }
  }
  return newBoard;
}

function clearLines(board) {
  let cleared = 0;
  const newBoard = board.filter((row) => {
    const full = row.every(Boolean);
    if (full) cleared++;
    return !full;
  });
  while (newBoard.length < ROWS) newBoard.unshift(Array(COLS).fill(null));
  return { newBoard, cleared };
}

function ghostDrop(board, piece, pos) {
  let gy = pos.y;
  while (!collide(board, piece, { x: pos.x, y: gy + 1 })) gy++;
  return gy;
}

function scoreForLines(n) {
  switch (n) {
    case 1: return 100;
    case 2: return 300;
    case 3: return 500;
    case 4: return 800;
    default: return 0;
  }
}

function dropIntervalForLevel(level) {
  return Math.max(80, Math.floor(800 * Math.pow(0.9, level - 1)));
}

export default function TetrisCanvasGame() {
  const canvasRef = useRef(null);
  const previewRef = useRef(null);
  const [board, setBoard] = useState(() => createBoard());
  const rng = useMemo(() => getBagRNG(), []);
  const [current, setCurrent] = useState(() => spawn(rng));
  const [nextType, setNextType] = useState(() => rng());
  const [pos, setPos] = useState({ x: 3, y: -2 });
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [paused, setPaused] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [lastDropAt, setLastDropAt] = useState(() => (typeof performance !== "undefined" ? performance.now() : Date.now()));

  function spawn(rngFn) {
    const type = rngFn();
    return { type, rotation: 0, shape: ROTATIONS[type][0] };
  }

  function resetGame() {
    setBoard(createBoard());
    setCurrent(spawn(rng));
    setNextType(rng());
    setPos({ x: 3, y: -2 });
    setScore(0);
    setLines(0);
    setLevel(1);
    setPaused(false);
    setGameOver(false);
    setLastDropAt(typeof performance !== "undefined" ? performance.now() : Date.now());
  }

  useEffect(() => {
    function handleKey(e) {
      if (gameOver) return;
      if (e.repeat && ["ArrowLeft", "ArrowRight", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
      }
      switch (e.key) {
        case "p":
        case "P":
          setPaused((p) => !p);
          break;
        case "r":
        case "R":
          resetGame();
          break;
        case "ArrowLeft":
          e.preventDefault();
          tryMove(-1, 0);
          break;
        case "ArrowRight":
          e.preventDefault();
          tryMove(1, 0);
          break;
        case "ArrowDown":
          e.preventDefault();
          tickDown();
          setScore((s) => s + 1);
          break;
        case "ArrowUp":
          e.preventDefault();
          rotate(+1);
          break;
        case "z":
        case "Z":
          e.preventDefault();
          rotate(-1);
          break;
        case " ":
          e.preventDefault();
          hardDrop();
          break;
        default:
          break;
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [board, current, pos, gameOver, paused]);

  function tryMove(dx, dy) {
    if (paused) return;
    const newPos = { x: pos.x + dx, y: pos.y + dy };
    if (!collide(board, current, newPos)) setPos(newPos);
  }

  function rotate(dir) {
    if (paused) return;
    const maxRot = ROTATIONS[current.type].length;
    const nextRot = (current.rotation + (dir > 0 ? 1 : -1) + maxRot) % maxRot;
    const nextShape = ROTATIONS[current.type][nextRot];
    const rotated = { ...current, rotation: nextRot, shape: nextShape };
    const kicks = [0, -1, 1, -2, 2];
    for (const k of kicks) {
      const newPos = { x: pos.x + k, y: pos.y };
      if (!collide(board, rotated, newPos)) {
        setCurrent(rotated);
        setPos(newPos);
        return;
      }
    }
  }

  function hardDrop() {
    if (paused) return;
    const gy = ghostDrop(board, current, pos);
    const newBoard = merge(board, current, { x: pos.x, y: gy }, current.type);
    lockAndSpawn(newBoard);
    setScore((s) => s + (gy - pos.y) * 2);
  }

  function tickDown() {
    if (paused) return;
    const newPos = { x: pos.x, y: pos.y + 1 };
    if (!collide(board, current, newPos)) {
      setPos(newPos);
    } else {
      const newBoard = merge(board, current, pos, current.type);
      lockAndSpawn(newBoard);
    }
  }

  function lockAndSpawn(newBoard) {
    const { newBoard: clearedBoard, cleared } = clearLines(newBoard);
    if (cleared > 0) {
      setScore((s) => s + scoreForLines(cleared) * level);
      setLines((ln) => ln + cleared);
      setLevel((lv) => 1 + Math.floor((lines + cleared) / 10));
    }
    const next = { type: nextType, rotation: 0, shape: ROTATIONS[nextType][0] };
    const startPos = { x: 3, y: -2 };
    if (collide(clearedBoard, next, startPos)) {
      setBoard(clearedBoard);
      setGameOver(true);
      setPaused(false);
      return;
    }
    setBoard(clearedBoard);
    setCurrent(next);
    setNextType(rng());
    setPos(startPos);
    setLastDropAt(typeof performance !== "undefined" ? performance.now() : Date.now());
  }

  useEffect(() => {
    let rafId = 0;
    function loop(now) {
      const interval = dropIntervalForLevel(level);
      if (!paused && !gameOver && now - lastDropAt >= interval) {
        tickDown();
        setLastDropAt(now);
      }
      draw();
      rafId = requestAnimationFrame(loop);
    }
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [level, paused, gameOver, lastDropAt, board, current, pos]);

  function drawCell(ctx, x, y, color, size) {
    ctx.fillStyle = color;
    ctx.fillRect(x * size, y * size, size, size);
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x * size, y * size + size);
    ctx.lineTo(x * size, y * size);
    ctx.lineTo(x * size + size, y * size);
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.moveTo(x * size + size, y * size);
    ctx.lineTo(x * size + size, y * size + size);
    ctx.lineTo(x * size, y * size + size);
    ctx.stroke();
  }

  function draw() {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    canvas.width = COLS * BLOCK;
    canvas.height = ROWS * BLOCK;

    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = board[r][c];
        if (cell) drawCell(ctx, c, r, COLORS[cell] || COLORS.X, BLOCK);
      }
    }

    if (!gameOver) {
      const gy = ghostDrop(board, current, pos);
      for (let r = 0; r < current.shape.length; r++) {
        for (let c = 0; c < current.shape[0].length; c++) {
          if (!current.shape[r][c]) continue;
          const x = pos.x + c;
          const y = gy + r;
          if (y < 0) continue;
          ctx.globalAlpha = 0.25;
          drawCell(ctx, x, y, COLORS[current.type], BLOCK);
          ctx.globalAlpha = 1;
        }
      }
    }

    for (let r = 0; r < current.shape.length; r++) {
      for (let c = 0; c < current.shape[0].length; c++) {
        if (!current.shape[r][c]) continue;
        const x = pos.x + c;
        const y = pos.y + r;
        if (y >= 0) drawCell(ctx, x, y, COLORS[current.type], BLOCK);
      }
    }

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * BLOCK, 0);
      ctx.lineTo(x * BLOCK, ROWS * BLOCK);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * BLOCK);
      ctx.lineTo(COLS * BLOCK, y * BLOCK);
      ctx.stroke();
    }

    const pCanvas = previewRef.current;
    const pCtx = pCanvas.getContext("2d");
    const shape = ROTATIONS[nextType][0];
    const w = 4 * PREVIEW_BLOCK;
    const h = 4 * PREVIEW_BLOCK;
    pCanvas.width = w;
    pCanvas.height = h;
    pCtx.fillStyle = "#0b1220";
    pCtx.fillRect(0, 0, w, h);
    const offX = Math.floor((4 - shape[0].length) / 2);
    const offY = Math.floor((4 - shape.length) / 2);
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[0].length; c++) {
        if (shape[r][c]) drawCell(pCtx, c + offX, r + offY, COLORS[nextType], PREVIEW_BLOCK);
      }
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="grid lg:grid-cols-[auto_auto] gap-6 items-start">
        <div className="space-y-3">
          <canvas
            ref={canvasRef}
            className="rounded-2xl shadow-xl ring-1 ring-white/10"
            style={{ width: COLS * BLOCK, height: ROWS * BLOCK }}
          />
          <div className="flex items-center gap-2">
            <button
              className="px-4 py-2 rounded-2xl bg-slate-800 hover:bg-slate-700 transition shadow"
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? "Resume (P)" : "Pause (P)"}
            </button>
            <button
              className="px-4 py-2 rounded-2xl bg-slate-800 hover:bg-slate-700 transition shadow"
              onClick={resetGame}
            >
              Reset (R)
            </button>
            <div className="ml-auto text-sm opacity-80">
              Controls: ← → move · ↓ soft · ↑/Z rotate · Space hard
            </div>
          </div>
        </div>

        <div className="w-64 space-y-4">
          <div className="p-4 rounded-2xl bg-slate-900/60 ring-1 ring-white/10">
            <div className="text-xl font-semibold">Next</div>
            <canvas ref={previewRef} className="mt-3 rounded-xl ring-1 ring-white/10" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Score" value={score} />
            <Stat label="Lines" value={lines} />
            <Stat label="Level" value={level} />
            <Stat label="State" value={gameOver ? "Game Over" : paused ? "Paused" : "Playing"} />
          </div>
          {gameOver && (
            <div className="p-4 rounded-2xl bg-rose-950/60 ring-1 ring-rose-500/20 text-rose-200">
              <div className="text-lg font-semibold">Game Over</div>
              <div className="text-sm opacity-90">Press R to restart.</div>
            </div>
          )}
          <div className="p-3 rounded-2xl bg-slate-900/50 text-xs leading-5 opacity-80 ring-1 ring-white/10">
            <p>Tip: Hard drop with Space for bonus points. Every 10 cleared lines increases the level and speed.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="p-4 rounded-2xl bg-slate-900/60 ring-1 ring-white/10 text-center">
      <div className="text-sm opacity-80">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
    </div>
  );
}
