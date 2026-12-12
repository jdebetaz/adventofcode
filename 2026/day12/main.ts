
import { readFileSync } from "node:fs";
import { Command } from "commander";

const SIZE = 19;
const ROOM_COUNT = 4;
const EXPANSIONS = 8;

const NORTH = 0;
const EAST = 1;
const SOUTH = 2;
const WEST = 3;

const DIRECTIONS = [
  { row: 0, col: 1 },
  { row: 0, col: -1 },
  { row: 1, col: 0 },
  { row: -1, col: 0 },
];

const PORTALS = [
  { row: 0, col: Math.floor(SIZE / 2) },
  { row: Math.floor(SIZE / 2), col: SIZE - 1 },
  { row: SIZE - 1, col: Math.floor(SIZE / 2) },
  { row: Math.floor(SIZE / 2), col: 0 },
];

type Room = {
  recursive: string[];
  mundane: string[];
};

type DistanceMatrix = number[][];
type Edge = { to: number; cost: number };
type HeapEntry = { node: number; distance: number };

class MinHeap {
  private items: HeapEntry[] = [];

  push(entry: HeapEntry): void {
    let index = this.items.length;
    this.items.push(entry);

    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);

      if (this.items[parent].distance <= entry.distance) {
        break;
      }

      this.items[index] = this.items[parent];
      index = parent;
    }

    this.items[index] = entry;
  }

  pop(): HeapEntry | undefined {
    if (this.items.length === 0) {
      return undefined;
    }

    const first = this.items[0];
    const last = this.items.pop();

    if (this.items.length > 0 && last !== undefined) {
      let index = 0;

      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;

        if (left >= this.items.length) {
          break;
        }

        let smallest = left;

        if (
          right < this.items.length &&
          this.items[right].distance < this.items[left].distance
        ) {
          smallest = right;
        }

        if (
          this.items[smallest].distance >= last.distance
        ) {
          break;
        }

        this.items[index] = this.items[smallest];
        index = smallest;
      }

      this.items[index] = last;
    }

    return first;
  }

  get size(): number {
    return this.items.length;
  }
}

function parseRooms(input: string): Map<string, Room> {
  const lines = input.split(/\r?\n/);
  const rooms = new Map<string, Room>();

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^Room "(.+)":$/);

    if (!match) {
      continue;
    }

    const name = match[1];

    i++;

    while (i < lines.length && lines[i].trim() === "") {
      i++;
    }

    const recursive = lines
      .slice(i, i + SIZE)
      .map((line) => line.trim());

    i += SIZE;

    while (i < lines.length && lines[i].trim() === "") {
      i++;
    }

    const mundane = lines
      .slice(i, i + SIZE)
      .map((line) => line.trim());

    i += SIZE - 1;

    if (
      recursive.length !== SIZE ||
      mundane.length !== SIZE ||
      recursive.some((line) => line.length !== SIZE) ||
      mundane.some((line) => line.length !== SIZE)
    ) {
      throw new Error(`Invalid room definition: ${name}`);
    }

    rooms.set(name, { recursive, mundane });
  }

  if (rooms.size === 0) {
    throw new Error("No room definitions found.");
  }

  return rooms;
}

function calculateMundaneDistances(
  rooms: Map<string, Room>,
): Map<string, DistanceMatrix> {
  const results = new Map<string, DistanceMatrix>();

  for (const [name, room] of rooms) {
    const matrix = Array.from(
      { length: ROOM_COUNT },
      () => Array.from({ length: ROOM_COUNT }, () => Infinity),
    );

    for (let source = 0; source < ROOM_COUNT; source++) {
      const start = PORTALS[source];
      const distances = new Int32Array(SIZE * SIZE).fill(-1);
      const queue = new Int32Array(SIZE * SIZE);

      const startIndex = start.row * SIZE + start.col;

      distances[startIndex] = 0;

      let head = 0;
      let tail = 0;

      queue[tail++] = startIndex;

      while (head < tail) {
        const current = queue[head++];
        const row = Math.floor(current / SIZE);
        const col = current % SIZE;

        for (const direction of DIRECTIONS) {
          const nextRow = row + direction.row;
          const nextCol = col + direction.col;

          if (
            nextRow < 0 ||
            nextRow >= SIZE ||
            nextCol < 0 ||
            nextCol >= SIZE
          ) {
            continue;
          }

          if (room.mundane[nextRow][nextCol] !== ".") {
            continue;
          }

          const next = nextRow * SIZE + nextCol;

          if (distances[next] !== -1) {
            continue;
          }

          distances[next] = distances[current] + 1;
          queue[tail++] = next;
        }
      }

      for (let target = 0; target < ROOM_COUNT; target++) {
        const portal = PORTALS[target];
        const index = portal.row * SIZE + portal.col;

        if (distances[index] !== -1) {
          matrix[source][target] = distances[index];
        }
      }
    }

    results.set(name, matrix);
  }

  return results;
}

function nodeAt(row: number, col: number, side: number): number {
  return (row * SIZE + col) * ROOM_COUNT + side;
}

function composeLevel(
  rooms: Map<string, Room>,
  previous: Map<string, DistanceMatrix>,
): Map<string, DistanceMatrix> {
  const results = new Map<string, DistanceMatrix>();
  const nodeCount = SIZE * SIZE * ROOM_COUNT;

  for (const [name, room] of rooms) {
    const graph: Edge[][] = Array.from(
      { length: nodeCount },
      () => [],
    );

    function connect(from: number, to: number, cost: number): void {
      graph[from].push({ to, cost });
      graph[to].push({ to: from, cost });
    }

    // Connections inside each child room.
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const childName = room.recursive[row][col];
        const childDistances = previous.get(childName);

        if (!childDistances) {
          throw new Error(`Unknown room type: ${childName}`);
        }

        for (let a = 0; a < ROOM_COUNT; a++) {
          for (let b = a + 1; b < ROOM_COUNT; b++) {
            const distance = childDistances[a][b];

            if (!Number.isFinite(distance)) {
              continue;
            }

            connect(
              nodeAt(row, col, a),
              nodeAt(row, col, b),
              distance,
            );
          }
        }

        // Connect adjacent child rooms horizontally.
        if (col + 1 < SIZE) {
          connect(
            nodeAt(row, col, EAST),
            nodeAt(row, col + 1, WEST),
            1,
          );
        }

        // Connect adjacent child rooms vertically.
        if (row + 1 < SIZE) {
          connect(
            nodeAt(row, col, SOUTH),
            nodeAt(row + 1, col, NORTH),
            1,
          );
        }
      }
    }

    // Calculate distances between the parent's four portals.
    const matrix = Array.from(
      { length: ROOM_COUNT },
      () => Array.from({ length: ROOM_COUNT }, () => Infinity),
    );

    for (let source = 0; source < ROOM_COUNT; source++) {
      const portal = PORTALS[source];
      const start = nodeAt(portal.row, portal.col, source);

      const distances = new Float64Array(nodeCount).fill(Infinity);
      const heap = new MinHeap();

      distances[start] = 0;
      heap.push({ node: start, distance: 0 });

      while (heap.size > 0) {
        const current = heap.pop();

        if (!current) {
          break;
        }

        const { node, distance } = current;

        if (distance !== distances[node]) {
          continue;
        }

        for (const edge of graph[node]) {
          const nextDistance = distance + edge.cost;

          if (nextDistance >= distances[edge.to]) {
            continue;
          }

          distances[edge.to] = nextDistance;

          heap.push({
            node: edge.to,
            distance: nextDistance,
          });
        }
      }

      for (let target = 0; target < ROOM_COUNT; target++) {
        const targetPortal = PORTALS[target];

        matrix[source][target] = distances[
          nodeAt(
            targetPortal.row,
            targetPortal.col,
            target,
          )
        ];
      }
    }

    results.set(name, matrix);
  }

  return results;
}

function solve(input: string): number {
  const rooms = parseRooms(input);

  if (!rooms.has("T")) {
    throw new Error('Root room "T" was not found.');
  }

  console.log(`Loaded ${rooms.size} room types.`);

  // Level zero: every room is deployed in mundane mode.
  let distances = calculateMundaneDistances(rooms);

  // The initial T template plus eight recursive expansions.
  for (let level = 0; level <= EXPANSIONS; level++) {
    console.log(`Calculating recursive level ${level + 1}...`);

    distances = composeLevel(rooms, distances);
  }

  const root = distances.get("T");

  if (!root) {
    throw new Error('Could not calculate root room "T".');
  }

  const answer = root[WEST][EAST];

  if (!Number.isSafeInteger(answer)) {
    throw new Error(`Invalid or unreachable result: ${answer}`);
  }

  return answer;
}

// -----------------------------------------------------------------------------
// CLI
// -----------------------------------------------------------------------------

const program = new Command();

program
  .name("advent-of-code")
  .description("Advent of Code 2026 - Day 12: Unfathomable Workshop")
  .requiredOption(
    "-p, --part <number>",
    "Puzzle part (only part 1 is available)",
    (value: string) => {
      const part = Number(value);

      if (part !== 1) {
        throw new Error("Only part 1 is available.");
      }

      return part;
    },
  );

program.parse(process.argv);

const { part } = program.opts<{ part: number }>();

try {
  const input = readFileSync("input.txt", "utf-8");
  const result = solve(input);

  console.log("");
  console.log(`Day 12 - Part ${part}`);
  console.log(`Answer: ${result}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
