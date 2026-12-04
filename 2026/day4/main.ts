import { readFileSync } from 'node:fs';
import { Command } from 'commander';

const program = new Command();

program
	.name('advent-of-code')
	.description('Advent of Code 2026 - Day 4: Perilous Pier')
	.requiredOption('-p, --part <number>', 'Puzzle part (1 or 2)', (value: string) => {
		const part = Number(value);

		if (![1, 2].includes(part)) {
			throw new Error('Part must be either 1 or 2');
		}

		return part;
	});

program.parse(process.argv);

const { part } = program.opts<{ part: number }>();

function minimumInstructions(barcode: string): number {
	for (let length = 1; length <= barcode.length; length++) {
		const instructions = Array.from<string | null>({ length }, () => null);

		let valid = true;

		for (let i = 0; i < barcode.length; i++) {
			const color = barcode[i];

			if (color === '?') continue;

			const position = i % length;

			if (instructions[position] !== null && instructions[position] !== color) {
				valid = false;
				break;
			}

			instructions[position] = color;
		}

		if (valid) {
			return length;
		}
	}

	return barcode.length;
}

function solve(input: string, part: number): number {
	if (part === 1) {
		const barcodes = input
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean);

		return barcodes.reduce((total, barcode) => total + minimumInstructions(barcode), 0);
	}

	// Part 2: Remove all whitespace to create one giant barcode
	const barcode = input.replace(/\s/g, '');

	if (!barcode) {
		throw new Error('Input is empty');
	}

	return minimumInstructions(barcode);
}

try {
	const input = readFileSync('input.txt', 'utf-8');
	const result = solve(input, part);

	console.log(`Day 4 - Part ${part}`);
	console.log(`Answer: ${result}`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
