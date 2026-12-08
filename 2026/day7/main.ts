import { readFileSync } from 'node:fs';
import { Command } from 'commander';

type Point = {
	x: number;
	y: number;
};

type Instruction =
	| {
			type: 'absolute';
			name: string;
			point: Point;
	  }
	| {
			type: 'offset';
			name: string;
			from: string;
			dx: number;
			dy: number;
	  }
	| {
			type: 'between';
			name: string;
			first: string;
			second: string;
	  };

type Equation = {
	coefficients: Map<number, number>;
	x: number;
	y: number;
};

const EPSILON = 1e-10;

function parseInput(input: string): Instruction[] {
	const instructions: Instruction[] = [];

	for (const line of input.split(/\r?\n/)) {
		const trimmed = line.trim();

		if (!trimmed) continue;

		let match = trimmed.match(/^([A-Z]+) is at (-?\d+),(-?\d+)$/);

		if (match) {
			instructions.push({
				type: 'absolute',
				name: match[1],
				point: {
					x: Number(match[2]),
					y: Number(match[3]),
				},
			});

			continue;
		}

		match = trimmed.match(/^([A-Z]+) is ([+-]\d+),([+-]\d+) from ([A-Z]+)$/);

		if (match) {
			instructions.push({
				type: 'offset',
				name: match[1],
				dx: Number(match[2]),
				dy: Number(match[3]),
				from: match[4],
			});

			continue;
		}

		match = trimmed.match(/^([A-Z]+) is between ([A-Z]+) and ([A-Z]+)$/);

		if (match) {
			instructions.push({
				type: 'between',
				name: match[1],
				first: match[2],
				second: match[3],
			});

			continue;
		}

		throw new Error(`Invalid instruction: ${trimmed}`);
	}

	return instructions;
}

function addCoefficient(coefficients: Map<number, number>, index: number, value: number): void {
	const result = (coefficients.get(index) ?? 0) + value;

	if (Math.abs(result) < EPSILON) {
		coefficients.delete(index);
	} else {
		coefficients.set(index, result);
	}
}

function buildEquations(instructions: Instruction[], indexes: Map<string, number>): Equation[] {
	const equations: Equation[] = [];

	for (const instruction of instructions) {
		const coefficients = new Map<number, number>();

		switch (instruction.type) {
			case 'absolute': {
				addCoefficient(coefficients, indexes.get(instruction.name)!, 1);

				equations.push({
					coefficients,
					x: instruction.point.x,
					y: instruction.point.y,
				});

				break;
			}

			case 'offset': {
				addCoefficient(coefficients, indexes.get(instruction.name)!, 1);

				addCoefficient(coefficients, indexes.get(instruction.from)!, -1);

				equations.push({
					coefficients,
					x: instruction.dx,
					y: instruction.dy,
				});

				break;
			}

			case 'between': {
				addCoefficient(coefficients, indexes.get(instruction.name)!, 2);

				addCoefficient(coefficients, indexes.get(instruction.first)!, -1);

				addCoefficient(coefficients, indexes.get(instruction.second)!, -1);

				equations.push({
					coefficients,
					x: 0,
					y: 0,
				});

				break;
			}
		}
	}

	return equations;
}

function solveLinearSystem(
	equations: Equation[],
	variableCount: number,
): {
	x: number[];
	y: number[];
	pivots: number[];
	rows: Equation[];
} {
	const rows = equations.map((equation) => ({
		coefficients: new Map(equation.coefficients),
		x: equation.x,
		y: equation.y,
	}));

	const pivots: number[] = [];
	let pivotRow = 0;

	// Forward elimination.
	for (let column = 0; column < variableCount && pivotRow < rows.length; column++) {
		let selectedRow = -1;
		let smallestRow = Number.POSITIVE_INFINITY;

		// Choose the sparsest available pivot row.
		for (let row = pivotRow; row < rows.length; row++) {
			const coefficient = rows[row].coefficients.get(column) ?? 0;

			if (Math.abs(coefficient) > EPSILON && rows[row].coefficients.size < smallestRow) {
				selectedRow = row;
				smallestRow = rows[row].coefficients.size;
			}
		}

		if (selectedRow === -1) continue;

		// Swap rows.
		[rows[pivotRow], rows[selectedRow]] = [rows[selectedRow], rows[pivotRow]];

		const pivot = rows[pivotRow];
		const pivotValue = pivot.coefficients.get(column)!;

		// Normalize the pivot row.
		for (const [index, value] of pivot.coefficients) {
			pivot.coefficients.set(index, value / pivotValue);
		}

		pivot.x /= pivotValue;
		pivot.y /= pivotValue;

		// Eliminate the pivot column from subsequent rows.
		for (let row = pivotRow + 1; row < rows.length; row++) {
			const current = rows[row];
			const factor = current.coefficients.get(column) ?? 0;

			if (Math.abs(factor) < EPSILON) continue;

			for (const [index, value] of pivot.coefficients) {
				const updated = (current.coefficients.get(index) ?? 0) - factor * value;

				if (Math.abs(updated) < EPSILON) {
					current.coefficients.delete(index);
				} else {
					current.coefficients.set(index, updated);
				}
			}

			current.x -= factor * pivot.x;
			current.y -= factor * pivot.y;
		}

		pivots.push(column);
		pivotRow++;
	}

	// Check for inconsistent equations.
	for (let row = pivotRow; row < rows.length; row++) {
		if (rows[row].coefficients.size === 0 && (Math.abs(rows[row].x) > EPSILON || Math.abs(rows[row].y) > EPSILON)) {
			throw new Error('Inconsistent location instructions');
		}
	}

	// Back substitution. Free variables are initially set to zero.
	const x = Array.from({ length: variableCount }, () => 0);
	const y = Array.from({ length: variableCount }, () => 0);

	for (let row = pivots.length - 1; row >= 0; row--) {
		const pivotColumn = pivots[row];
		const equation = rows[row];

		let resultX = equation.x;
		let resultY = equation.y;

		for (const [column, coefficient] of equation.coefficients) {
			if (column === pivotColumn) continue;

			resultX -= coefficient * x[column];
			resultY -= coefficient * y[column];
		}

		x[pivotColumn] = resultX;
		y[pivotColumn] = resultY;
	}

	return { x, y, pivots, rows };
}

function solve(input: string, part: number): string {
	const instructions = parseInput(input);

	// Keep every distinct location, including referenced locations.
	const names = new Set<string>();

	for (const instruction of instructions) {
		names.add(instruction.name);

		if (instruction.type === 'offset') {
			names.add(instruction.from);
		}

		if (instruction.type === 'between') {
			names.add(instruction.first);
			names.add(instruction.second);
		}
	}

	const sortedNames = [...names].sort();
	const indexes = new Map(sortedNames.map((name, index) => [name, index]));

	const equations = buildEquations(instructions, indexes);

	const result = solveLinearSystem(equations, sortedNames.length);

	const target = part === 1 ? 'SHOVEL' : 'X';
	const targetIndex = indexes.get(target);

	if (targetIndex === undefined) {
		throw new Error(`Location ${target} was not found`);
	}

	// Check that the target is uniquely determined.
	const pivotPosition = result.pivots.indexOf(targetIndex);

	if (pivotPosition === -1) {
		throw new Error(`${target} coordinates are not uniquely determined`);
	}

	const pivotEquation = result.rows[pivotPosition];
	const pivotSet = new Set(result.pivots);

	for (const [column, coefficient] of pivotEquation.coefficients) {
		if (!pivotSet.has(column) && Math.abs(coefficient) > EPSILON) {
			throw new Error(`${target} coordinates depend on an undetermined location`);
		}
	}

	const point: Point = {
		x: result.x[targetIndex],
		y: result.y[targetIndex],
	};

	if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
		throw new Error(`Invalid coordinates for ${target}`);
	}

	if (Math.abs(point.x - Math.round(point.x)) > 1e-6 || Math.abs(point.y - Math.round(point.y)) > 1e-6) {
		throw new Error(`${target} coordinates are not integers`);
	}

	return `${Math.round(point.x)},${Math.round(point.y)}`;
}

const program = new Command();

program
	.name('advent-of-code')
	.description('Advent of Code 2026 - Day 7: Lava Flows')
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

	console.log(`Day 7 - Part ${part}`);
	console.log(`Answer: ${result}`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
