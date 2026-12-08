import { readFileSync } from 'node:fs';
import { Command } from 'commander';

type PuzzleInput = {
	seed: string;
	passwordStart: bigint;
	passwordLength: number;
};

const PART_TWO_OFFSET = 100_000_000_000_000n;

function parseInput(input: string): PuzzleInput {
	const seed = input.match(/Seed:\s*(\S+)/i)?.[1];
	const passwordStart = input.match(/Password start:\s*(\d+)/i)?.[1];
	const passwordLength = input.match(/Password length:\s*(\d+)/i)?.[1];

	if (!seed || !passwordStart || !passwordLength) {
		throw new Error('Invalid input format');
	}

	return {
		seed,
		passwordStart: BigInt(passwordStart),
		passwordLength: Number(passwordLength),
	};
}

function integerSquareRoot(value: bigint): bigint {
	if (value < 0n) {
		throw new Error('Cannot calculate square root of a negative number');
	}

	if (value < 2n) return value;

	let x = value;
	let y = (x + 1n) / 2n;

	while (y < x) {
		x = y;
		y = (x + value / x) / 2n;
	}

	return x;
}

function triangularNumber(n: bigint): bigint {
	return (n * (n + 1n)) / 2n;
}

/**
 * Returns the character at a zero-based position
 * without generating the complete extended string.
 */
function getCharacterAt(seed: string, position: bigint): string {
	const seedLength = BigInt(seed.length);

	if (position < 0n) {
		throw new Error('Invalid character position');
	}

	while (position >= seedLength) {
		// Find the extension step containing this position.
		const offset = position - seedLength;

		// Find the smallest step N for which:
		// N * (N + 1) / 2 > offset
		const discriminant = 1n + 8n * (offset + 1n);

		let step = (integerSquareRoot(discriminant) - 1n) / 2n;

		while (triangularNumber(step) <= offset) {
			step++;
		}

		while (step > 0n && triangularNumber(step - 1n) > offset) {
			step--;
		}

		// Length of the string before this extension step.
		const previousLength = seedLength + triangularNumber(step - 1n);

		// The appended block is the reverse of:
		// previousString[step - 1 ... 2 * step - 2]
		//
		// Map the requested position back into the previous string.
		const positionInBlock = position - previousLength;

		position = 2n * step - 2n - positionInBlock;
	}

	return seed[Number(position)];
}

function generatePassword(puzzle: PuzzleInput, part: number): string {
	const passwordStart = puzzle.passwordStart + (part === 2 ? PART_TWO_OFFSET : 0n);

	if (passwordStart < 1n || puzzle.passwordLength < 1) {
		throw new Error('Invalid password parameters');
	}

	const firstPosition = passwordStart - 1n;

	let password = '';

	for (let i = 0; i < puzzle.passwordLength; i++) {
		password += getCharacterAt(puzzle.seed, firstPosition + BigInt(i));
	}

	return password;
}

function solve(input: string, part: number): string {
	const puzzle = parseInput(input);
	return generatePassword(puzzle, part);
}

const program = new Command();

program
	.name('advent-of-code')
	.description('Advent of Code 2026 - Day 8: Word Pass')
	.requiredOption('-p, --part <number>', 'Puzzle part (1 or 2)', (value: string) => {
		const part = Number(value);

		if (![1, 2].includes(part)) {
			throw new Error('Part must be either 1 or 2');
		}

		return part;
	});

program.parse(process.argv);

const { part } = program.opts<{ part: number }>();

try {
	const input = readFileSync('input.txt', 'utf-8');
	const result = solve(input, part);

	console.log(`Day 8 - Part ${part}`);
	console.log(`Answer: ${result}`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
