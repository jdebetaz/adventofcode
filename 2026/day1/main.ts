
import { readFileSync } from "node:fs";
import { Command } from "commander";

const program = new Command();

program
  .name("advent-of-code")
  .description("Advent of Code 2026 - Day 1: Dusty Shed")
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

function solve(input: string, part: number): number {
  const ids = input.trim().split(/\s+/).map(Number);

  const frequencies = new Map<number, number>();

  for (const id of ids) {
    frequencies.set(id, (frequencies.get(id) ?? 0) + 1);
  }

  const sorted = [...frequencies.entries()].sort((a, b) =>
    part === 1 ? b[1] - a[1] : a[1] - b[1]
  );

  const selected = sorted.slice(0, 3);

  if (selected.length < 3) {
    throw new Error("Input must contain at least three unique IDs");
  }

  console.log("Selected IDs:", selected.map(([id]) => id));

  return selected.reduce((product, [id]) => product * id, 1);
}

try {
  const input = readFileSync("input.txt", "utf-8");
  const result = solve(input, part);

  console.log(`Part ${part}`);
  console.log(`Answer: ${result}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
