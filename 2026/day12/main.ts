import { readFileSync } from 'node:fs';
import { Command } from 'commander';

const program = new Command();

program
	.name('advent-of-code')
	.description('Advent of Code 2026 - Day 12')
	.requiredOption('-p, --part <number>', 'Puzzle part (1 or 2)', (value: string) => {
		const part = Number(value);

		if (part !== 1 && part !== 2) {
			throw new Error('Part must be either 1 or 2');
		}

		return part;
	});

program.parse(process.argv);

try {
	const input = readFileSync('input.txt', 'utf-8');
	const { part } = program.opts<{ part: number }>();

	const result = part === 1 ? solvePart1(input) : solvePart2(input);

	console.log(`Day 12 - Part ${part}`);
	console.log(`Answer: ${result}`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}

function solvePart1(input: string): bigint {
	throw new Error('Part 1 not implemented');
}

function solvePart2(input: string): bigint {
	throw new Error('Part 2 not implemented');
}
