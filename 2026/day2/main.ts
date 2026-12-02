
import { readFileSync } from "node:fs";
import { Command } from "commander";

const program = new Command();

program
  .name("advent-of-code")
  .description("Advent of Code 2026 - Day 2: Fulminating Farmland")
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

const COLORS = "roygbv";

function solve(input: string, part: number): number {
  const instructions = input.trim();

  if (!instructions || [...instructions].some(c => !COLORS.includes(c))) {
    throw new Error("Invalid or empty input");
  }

  let position = 0;
  let distance = 0;

  // Part 1: Follow instructions in their original order
  if (part === 1) {
    for (const instruction of instructions) {
      const target = COLORS.indexOf(instruction);

      const steps =
        (target - position + COLORS.length) % COLORS.length || COLORS.length;

      position = (position + steps) % COLORS.length;
      distance += steps;
    }

    return distance;
  }

  // Part 2: Count available instructions
  const counts = new Map<string, number>();

  for (const color of instructions) {
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }

  const rearranged: string[] = [];

  // Greedily select the instruction giving the longest movement
  while (rearranged.length < instructions.length) {
    let selectedColor: string | undefined;
    let maxSteps = 0;

    for (let steps = COLORS.length; steps >= 1; steps--) {
      const target = (position + steps) % COLORS.length;
      const color = COLORS[target];

      if ((counts.get(color) ?? 0) > 0) {
        selectedColor = color;
        maxSteps = steps;
        break;
      }
    }

    if (!selectedColor) {
      throw new Error("Unable to find a remaining instruction");
    }

    // Consume the selected instruction
    counts.set(selectedColor, counts.get(selectedColor)! - 1);

    rearranged.push(selectedColor);
    distance += maxSteps;
    position = (position + maxSteps) % COLORS.length;
  }

  return distance;
}

try {
  const input = readFileSync("input.txt", "utf-8");
  const result = solve(input, part);

  console.log(`Day 2 - Part ${part}`);
  console.log(`Answer: ${result}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
