import { readFileSync } from 'node:fs';
import { Command } from 'commander';

type Condition = {
	operator: '<' | '>';
	value: bigint;
};

type Instruction = {
	operation: 'add' | 'subtract';
	value: bigint;
	condition?: Condition;
};

type Interval = {
	min: bigint;
	max: bigint;
};

const program = new Command();

program
	.name('advent-of-code')
	.description('Advent of Code 2026 - Day 11: Sprawling Warehouse')
	.requiredOption('-p, --part <number>', 'Puzzle part (1 or 2)', (value: string) => {
		const part = Number(value);

		if (part !== 1 && part !== 2) {
			throw new Error('Part must be either 1 or 2');
		}

		return part;
	});

program.parse(process.argv);

const { part } = program.opts<{ part: number }>();

function parseInstructions(input: string): Instruction[] {
	return input
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			const match = line.match(/^acc = (?:acc \+ (-?\d+)|(-?\d+) - acc)(?: if acc ([<>]) (-?\d+))?$/);

			if (!match) {
				throw new Error(`Invalid instruction: ${line}`);
			}

			const [, addition, subtraction, operator, conditionValue] = match;

			const instruction: Instruction = {
				operation: addition !== undefined ? 'add' : 'subtract',
				value: BigInt(addition ?? subtraction),
			};

			if (operator !== undefined && conditionValue !== undefined) {
				instruction.condition = {
					operator,
					value: BigInt(conditionValue),
				};
			}

			return instruction;
		});
}

function executeProgram(instructions: Instruction[], initialValue: bigint): bigint {
	let accumulator = initialValue;

	for (const instruction of instructions) {
		const condition = instruction.condition;

		if (condition) {
			const valid = condition.operator === '<' ? accumulator < condition.value : accumulator > condition.value;

			if (!valid) {
				continue;
			}
		}

		if (instruction.operation === 'add') {
			accumulator += instruction.value;
		} else {
			accumulator = instruction.value - accumulator;
		}
	}

	return accumulator;
}

function intersect(interval: Interval, min: bigint | null, max: bigint | null): Interval | null {
	const lower = min === null || interval.min > min ? interval.min : min;

	const upper = max === null || interval.max < max ? interval.max : max;

	return lower <= upper ? { min: lower, max: upper } : null;
}

function mergeIntervals(intervals: Interval[]): Interval[] {
	if (intervals.length === 0) {
		return [];
	}

	intervals.sort((a, b) => (a.min < b.min ? -1 : a.min > b.min ? 1 : 0));

	const merged: Interval[] = [];
	let current = intervals[0];

	for (let i = 1; i < intervals.length; i++) {
		const next = intervals[i];

		if (next.min <= current.max + 1n) {
			current = {
				min: current.min,
				max: next.max > current.max ? next.max : current.max,
			};
		} else {
			merged.push(current);
			current = next;
		}
	}

	merged.push(current);

	return merged;
}

function reverseInstruction(targets: Interval[], instruction: Instruction): Interval[] {
	const results: Interval[] = [];
	const condition = instruction.condition;

	for (const target of targets) {
		// Reverse the executed instruction.
		let previous: Interval;

		if (instruction.operation === 'add') {
			previous = {
				min: target.min - instruction.value,
				max: target.max - instruction.value,
			};
		} else {
			previous = {
				min: instruction.value - target.max,
				max: instruction.value - target.min,
			};
		}

		if (!condition) {
			results.push(previous);
			continue;
		}

		const threshold = condition.value;

		if (condition.operator === '<') {
			// Executed branch: previous accumulator < threshold.
			const executed = intersect(previous, null, threshold - 1n);

			if (executed) {
				results.push(executed);
			}

			// Skipped branch: previous accumulator >= threshold.
			const skipped = intersect(target, threshold, null);

			if (skipped) {
				results.push(skipped);
			}
		} else {
			// Executed branch: previous accumulator > threshold.
			const executed = intersect(previous, threshold + 1n, null);

			if (executed) {
				results.push(executed);
			}

			// Skipped branch: previous accumulator <= threshold.
			const skipped = intersect(target, null, threshold);

			if (skipped) {
				results.push(skipped);
			}
		}
	}

	return mergeIntervals(results);
}

function countLocationIds(instructions: Instruction[], target: bigint): bigint {
	let possible: Interval[] = [{ min: target, max: target }];

	for (let i = instructions.length - 1; i >= 0; i--) {
		possible = reverseInstruction(possible, instructions[i]);

		if (possible.length === 0) {
			return 0n;
		}
	}

	return possible.reduce((total, interval) => total + interval.max - interval.min + 1n, 0n);
}

function solve(input: string, part: number): string {
	const instructions = parseInstructions(input);

	if (part === 1) {
		return executeProgram(instructions, 2026n).toString();
	}

	return countLocationIds(instructions, 2026n).toString();
}

try {
	const input = readFileSync('input.txt', 'utf-8');
	const result = solve(input, part);

	console.log(`Day 11 - Part ${part}`);
	console.log(`Answer: ${result}`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
