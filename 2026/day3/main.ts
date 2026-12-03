
import { readFileSync } from "node:fs";
import { Command } from "commander";

const program = new Command();

program
  .name("advent-of-code")
  .description("Advent of Code 2026 - Day 3: Foggy Forest")
  .requiredOption(
    "-p, --part <number>",
    "Puzzle part (1 or 2)",
    (value: string) => {
      const part = Number(value);

      if (![1, 2].includes(part)) {
        throw new Error("Part must be either 1 or 2");
      }

      return part;
    }
  );

program.parse(process.argv);

const { part } = program.opts<{ part: number }>();

type Point = {
  x: number;
  y: number;
};

function solve(input: string, part: number): number {
  const grid = input
    .trim()
    .split(/\r?\n/)
    .map(line => line.trim().split(""));

  if (
    grid.length === 0 ||
    grid[0].length === 0 ||
    grid.some(row => row.length !== grid[0].length)
  ) {
    throw new Error("Invalid grid");
  }

  const trees: Point[] = [];

  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      if (grid[y][x] === "#") {
        trees.push({ x, y });
      }
    }
  }

  const treeSet = new Set(
    trees.map(({ x, y }) => `${x},${y}`)
  );

  if (part === 1) {
    return countAxisAlignedSquares(trees, treeSet);
  }

  return countRotatedSquares(trees, treeSet);
}

function countAxisAlignedSquares(
  trees: Point[],
  treeSet: Set<string>
): number {
  let count = 0;

  for (const a of trees) {
    for (const b of trees) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;

      if (dx <= 0 || dy <= 0 || dx !== dy) continue;

      const c = `${a.x + dx},${a.y}`;
      const d = `${a.x},${a.y + dy}`;

      if (treeSet.has(c) && treeSet.has(d)) {
        count++;
      }
    }
  }

  return count;
}


function countRotatedSquares(
  trees: Point[],
  treeSet: Set<string>
): number {
  let count = 0;

  for (let i = 0; i < trees.length; i++) {
    const a = trees[i];

    for (let j = i + 1; j < trees.length; j++) {
      const b = trees[j];

      const dx = b.x - a.x;
      const dy = b.y - a.y;

      // Rotate the side vector 90 degrees
      const vx = -dy;
      const vy = dx;

      // First possible square
      const c1 = `${b.x + vx},${b.y + vy}`;
      const d1 = `${a.x + vx},${a.y + vy}`;

      if (treeSet.has(c1) && treeSet.has(d1)) {
        count++;
      }

      // Second possible square
      const c2 = `${b.x - vx},${b.y - vy}`;
      const d2 = `${a.x - vx},${a.y - vy}`;

      if (treeSet.has(c2) && treeSet.has(d2)) {
        count++;
      }
    }
  }

  // Each square is detected once for each of its four sides
  return count / 4;
}


try {
  const input = readFileSync("input.txt", "utf-8");
  const result = solve(input, part);

  console.log(`Day 3 - Part ${part}`);
  console.log(`Answer: ${result}`);
} catch (error) {
  console.error(
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
}
