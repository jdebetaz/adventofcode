
import { readFileSync } from "node:fs";
import { Command } from "commander";

type Graph = Map<number, Set<number>>;

type Position = {
  row: number;
  col: number;
};

type Coordinates = {
  x: number;
  y: number;
};

const ANCHORS = new Map<number, Coordinates>([
  [1, { x: 47, y: 30 }],
  [2, { x: 29, y: 59 }],
  [3, { x: 56, y: 35 }],
]);

const TARGET_ID = 2026;

function parseInput(input: string): Graph {
  const graph: Graph = new Map();

  function addConnection(a: number, b: number): void {
    if (!graph.has(a)) graph.set(a, new Set());
    if (!graph.has(b)) graph.set(b, new Set());

    graph.get(a)!.add(b);
    graph.get(b)!.add(a);
  }

  for (const line of input.trim().split(/\r?\n/)) {
    if (!line.trim()) continue;

    const match = line.trim().match(/^(\d+)-(.+)$/);

    if (!match) {
      throw new Error(`Invalid input line: ${line}`);
    }

    const id = Number(match[1]);

    if (!Number.isInteger(id)) {
      throw new Error(`Invalid light ID: ${match[1]}`);
    }

    if (!graph.has(id)) graph.set(id, new Set());

    for (const destination of match[2].split(",")) {
      const neighbour = Number(destination);

      if (!Number.isInteger(neighbour)) {
        throw new Error(`Invalid neighbour ID: ${destination}`);
      }

      addConnection(id, neighbour);
    }
  }

  return graph;
}

function bfs(graph: Graph, start: number): Map<number, number> {
  const distances = new Map<number, number>([[start, 0]]);
  const queue: number[] = [start];

  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    const distance = distances.get(current)!;

    for (const neighbour of graph.get(current) ?? []) {
      if (distances.has(neighbour)) continue;

      distances.set(neighbour, distance + 1);
      queue.push(neighbour);
    }
  }

  return distances;
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];

  return items.flatMap((item, index) =>
    permutations(items.filter((_, i) => i !== index))
      .map((rest) => [item, ...rest]),
  );
}

function reconstructGrid(graph: Graph): {
  size: number;
  positions: Map<number, Position>;
} {
  const size = Math.sqrt(graph.size);

  if (!Number.isInteger(size)) {
    throw new Error("The number of lights is not a perfect square");
  }

  const corners = [...graph.entries()]
    .filter(([, neighbours]) => neighbours.size === 2)
    .map(([id]) => id);

  if (corners.length !== 4) {
    throw new Error(`Expected 4 corners, found ${corners.length}`);
  }

  const distanceMaps = corners.map((corner) => bfs(graph, corner));

  const last = size - 1;

  // Try each possible ordering of the four corners:
  // top-left, top-right, bottom-left, bottom-right.
  for (const order of permutations([0, 1, 2, 3])) {
    const [topLeft, topRight, bottomLeft, bottomRight] =
      order.map((index) => distanceMaps[index]);

    const positions = new Map<number, Position>();
    let valid = true;

    for (const id of graph.keys()) {
      const a = topLeft.get(id);
      const b = topRight.get(id);
      const c = bottomLeft.get(id);
      const d = bottomRight.get(id);

      if (
        a === undefined ||
        b === undefined ||
        c === undefined ||
        d === undefined
      ) {
        valid = false;
        break;
      }

      const rowNumerator = a + b - c - d + 2 * last;
      const colNumerator = a + c - b - d + 2 * last;

      if (rowNumerator % 4 !== 0 || colNumerator % 4 !== 0) {
        valid = false;
        break;
      }

      const row = rowNumerator / 4;
      const col = colNumerator / 4;

      if (
        row < 0 || row >= size ||
        col < 0 || col >= size
      ) {
        valid = false;
        break;
      }

      positions.set(id, { row, col });
    }

    if (!valid || positions.size !== graph.size) continue;

    // Every light must occupy a unique grid position.
    const uniquePositions = new Set(
      [...positions.values()].map(({ row, col }) => `${row},${col}`),
    );

    if (uniquePositions.size !== graph.size) continue;

    // Verify that every wire connects orthogonally adjacent lights.
    for (const [id, neighbours] of graph) {
      const position = positions.get(id)!;

      for (const neighbour of neighbours) {
        const other = positions.get(neighbour)!;

        const distance =
          Math.abs(position.row - other.row) +
          Math.abs(position.col - other.col);

        if (distance !== 1) {
          valid = false;
          break;
        }
      }

      if (!valid) break;
    }

    if (valid) {
      return { size, positions };
    }
  }

  throw new Error("Could not reconstruct the square grid");
}

function solvePart1(
  positions: Map<number, Position>,
  size: number,
): number {
  if (size % 2 === 0) {
    throw new Error("The grid has no single center light");
  }

  const center = (size - 1) / 2;

  for (const [id, position] of positions) {
    if (position.row === center && position.col === center) {
      return id;
    }
  }

  throw new Error("Could not find the center light");
}

function solvePart2(
  positions: Map<number, Position>,
): Coordinates {
  const anchorIds = [...ANCHORS.keys()];
  const anchorCoordinates = [...ANCHORS.values()];

  const anchorPositions = anchorIds.map((id) => {
    const position = positions.get(id);

    if (!position) {
      throw new Error(`Anchor light ${id} was not found`);
    }

    return position;
  });

  const solutions = new Map<string, Coordinates>();

  // The grid can be flipped or rotated.
  // Try both axis assignments and both directions.
  for (const swap of [false, true]) {
    for (const signX of [-1, 1]) {
      for (const signY of [-1, 1]) {
        const axisX = (p: Position) => swap ? p.col : p.row;
        const axisY = (p: Position) => swap ? p.row : p.col;

        const offsetX =
          anchorCoordinates[0].x - signX * axisX(anchorPositions[0]);

        const offsetY =
          anchorCoordinates[0].y - signY * axisY(anchorPositions[0]);

        const matches = anchorPositions.every((position, index) => {
          const expected = anchorCoordinates[index];

          return (
            signX * axisX(position) + offsetX === expected.x &&
            signY * axisY(position) + offsetY === expected.y
          );
        });

        if (!matches) continue;

        const target = positions.get(TARGET_ID);

        if (!target) {
          throw new Error(`Light ${TARGET_ID} was not found`);
        }

        const result = {
          x: signX * axisX(target) + offsetX,
          y: signY * axisY(target) + offsetY,
        };

        solutions.set(`${result.x},${result.y}`, result);
      }
    }
  }

  if (solutions.size !== 1) {
    throw new Error(
      `Expected one coordinate solution, found ${solutions.size}`,
    );
  }

  return [...solutions.values()][0];
}

function solve(input: string, part: number): number | Coordinates {
  const graph = parseInput(input);
  const { size, positions } = reconstructGrid(graph);

  if (part === 1) {
    return solvePart1(positions, size);
  }

  return solvePart2(positions);
}

// CLI
const program = new Command();

program
  .name("advent-of-code")
  .description("Advent of Code 2026 - Day 6: Obscured Airfield")
  .requiredOption(
    "-p, --part <number>",
    "Puzzle part (1 or 2)",
    (value: string) => {
      const part = Number(value);

      if (![1, 2].includes(part)) {
        throw new Error("Part must be either 1 or 2");
      }

      return part;
    },
  );

program.parse(process.argv);

try {
  const input = readFileSync("input.txt", "utf-8");
  const { part } = program.opts<{ part: number }>();

  const result = solve(input, part);

  console.log(`Day 6 - Part ${part}`);

  if (typeof result === "number") {
    console.log(`Answer: ${result}`);
  } else {
    console.log(`Light ${TARGET_ID}: ${result.x},${result.y}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
