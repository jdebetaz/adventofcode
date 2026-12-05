import { readFileSync } from 'node:fs';
import { Command } from 'commander';

type Button =
	| { type: 'append'; value: string }
	| { type: 'multiply'; value: bigint }
	| { type: 'divide'; value: bigint }
	| { type: 'replace'; from: string; to: string }
	| { type: 'oct' }
	| { type: 'backspace' };

const MAX_VALUE = 9999n;
const MAX_PRESSES = 3;

function parseButtons(input: string): Button[] {
	const matches = input.match(/\[([^\]]+)\]/g) ?? [];

	return matches.map((match): Button => {
		const value = match.slice(1, -1);

		if (/^\d+$/.test(value)) {
			return { type: 'append', value };
		}

		if (/^\*\d+$/.test(value)) {
			return {
				type: 'multiply',
				value: BigInt(value.slice(1)),
			};
		}

		if (/^\/\d+$/.test(value)) {
			const divisor = BigInt(value.slice(1));

			if (divisor === 0n) {
				throw new Error('Division by zero is not allowed');
			}

			return { type: 'divide', value: divisor };
		}

		const replacement = value.match(/^(\d+)->(\d+)$/);

		if (replacement) {
			return {
				type: 'replace',
				from: replacement[1],
				to: replacement[2],
			};
		}

		if (value === 'oct') {
			return { type: 'oct' };
		}

		if (value === 'bksp') {
			return { type: 'backspace' };
		}

		throw new Error(`Unknown button: ${match}`);
	});
}

function pressButton(value: bigint, button: Button): bigint {
	let result: bigint;

	switch (button.type) {
		case 'append': {
			const current = value === 0n ? '' : value.toString();
			result = BigInt(current + button.value);
			break;
		}

		case 'multiply':
			result = value * button.value;
			break;

		case 'divide':
			result = value / button.value;
			break;

		case 'replace':
			result = BigInt(value.toString().split(button.from).join(button.to));
			break;

		case 'oct':
			result = BigInt(value.toString(8));
			break;

		case 'backspace':
			result = value / 10n;
			break;
	}

	// If the result exceeds four digits, the button does nothing.
	return result > MAX_VALUE ? value : result;
}

function solvePart1(buttons: Button[]): bigint {
	const reachable = new Set<bigint>([0n]);
	let current = new Set<bigint>([0n]);

	for (let press = 0; press < MAX_PRESSES; press++) {
		const next = new Set<bigint>();

		for (const value of current) {
			for (const button of buttons) {
				const result = pressButton(value, button);

				if (!reachable.has(result)) {
					reachable.add(result);
					next.add(result);
				}
			}
		}

		current = next;
	}

	return sumValues(reachable);
}

function solvePart2(buttons: Button[]): bigint {
	const reachable = new Set<bigint>([0n]);
	const queue: bigint[] = [0n];

	// Explore every reachable state until the queue is exhausted.
	for (let index = 0; index < queue.length; index++) {
		const value = queue[index];

		for (const button of buttons) {
			const result = pressButton(value, button);

			if (!reachable.has(result)) {
				reachable.add(result);
				queue.push(result);
			}
		}
	}

	return sumValues(reachable);
}

function sumValues(values: Set<bigint>): bigint {
	let sum = 0n;

	for (const value of values) {
		sum += value;
	}

	return sum;
}

function solve(input: string, part: number): bigint {
	const buttons = parseButtons(input);

	return part === 1 ? solvePart1(buttons) : solvePart2(buttons);
}

// CLI
const program = new Command();

program
	.name('advent-of-code')
	.description('Advent of Code 2026 - Day 5: Rhythmic Factory')
	.requiredOption('-p, --part <number>', 'Puzzle part (1 or 2)', (value: string) => {
		const part = Number(value);

		if (![1, 2].includes(part)) {
			throw new Error('Part must be either 1 or 2');
		}

		return part;
	});

program.parse(process.argv);

try {
	const input = readFileSync('input.txt', 'utf-8');
	const { part } = program.opts<{ part: number }>();

	const result = solve(input, part);

	console.log(`Day 5 - Part ${part}`);
	console.log(`Answer: ${result}`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
