import { readFileSync } from 'node:fs';
import { Command } from 'commander';

type Shape = '|' | '-' | 'F' | '7' | 'L' | 'J';

type Direction = {
	dr: number;
	dc: number;
	bit: number;
	opposite: number;
};

type Edge = {
	a: number;
	b: number;
	dirA: number;
	dirB: number;
};

const SHAPES: Record<Shape, number> = {
	'|': 0b0101,
	'-': 0b1010,
	'F': 0b0110,
	'7': 0b1100,
	'L': 0b0011,
	'J': 0b1001,
};

const SHAPE_BY_MASK = new Map<number, Shape>(Object.entries(SHAPES).map(([shape, mask]) => [mask, shape as Shape]));

const PRINT_COST: Record<Shape, bigint> = {
	'|': 2n,
	'-': 3n,
	'F': 5n,
	'7': 7n,
	'L': 11n,
	'J': 13n,
};

const ALL_SHAPES = Object.values(SHAPES);

const DIRECTIONS: Direction[] = [
	{ dr: -1, dc: 0, bit: 0b0001, opposite: 0b0100 },
	{ dr: 0, dc: 1, bit: 0b0010, opposite: 0b1000 },
	{ dr: 1, dc: 0, bit: 0b0100, opposite: 0b0001 },
	{ dr: 0, dc: -1, bit: 0b1000, opposite: 0b0010 },
];

function parseInput(input: string): string[][] {
	const grid = input
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
		.map((line) => [...line]);

	if (grid.length === 0) {
		throw new Error('Input grid is empty');
	}

	const width = grid[0].length;

	if (grid.some((row) => row.length !== width)) {
		throw new Error('Input grid must be rectangular');
	}

	for (const row of grid) {
		for (const tile of row) {
			if (!['#', '.', ...Object.keys(SHAPES)].includes(tile)) {
				throw new Error(`Invalid tile: ${tile}`);
			}
		}
	}

	return grid;
}

function isConnected(shape: number, direction: number): boolean {
	return (shape & direction) !== 0;
}

function canConnect(shape: number, neighbors: number[], direction: Direction): boolean {
	const connects = isConnected(shape, direction.bit);

	return neighbors.some((neighbor) => connects === isConnected(neighbor, direction.opposite));
}

// -----------------------------------------------------------------------------
// Part 1: Local constraint propagation
// -----------------------------------------------------------------------------

function solvePartOne(grid: string[][]): bigint {
	const height = grid.length;
	const width = grid[0].length;

	const possibilities: number[][][] = grid.map((row) =>
		row.map((tile) => {
			if (tile === '#') return [];
			if (tile === '.') return [...ALL_SHAPES];

			return [SHAPES[tile as Shape]];
		}),
	);

	let changed = true;

	while (changed) {
		changed = false;

		for (let row = 0; row < height; row++) {
			for (let col = 0; col < width; col++) {
				const current = possibilities[row][col];

				if (current.length === 0) continue;

				for (const direction of DIRECTIONS) {
					const nr = row + direction.dr;
					const nc = col + direction.dc;

					const neighbors =
						nr < 0 || nr >= height || nc < 0 || nc >= width || grid[nr][nc] === '#' ? [0] : possibilities[nr][nc];

					const filtered = current.filter((shape) => canConnect(shape, neighbors, direction));

					if (filtered.length === 0) {
						throw new Error(`No valid shape at row ${row + 1}, column ${col + 1}`);
					}

					if (filtered.length !== current.length) {
						possibilities[row][col] = filtered;
						changed = true;
					}
				}
			}
		}
	}

	return calculatePrintTime(
		grid,
		possibilities.map((row) => row.map((shapes) => (shapes.length === 1 ? shapes[0] : null))),
	);
}

// -----------------------------------------------------------------------------
// Part 2: Hamiltonian cycle solver
// -----------------------------------------------------------------------------

function solvePartTwo(grid: string[][]): {
	time: bigint;
	repairedGrid: string[];
} {
	const height = grid.length;
	const width = grid[0].length;
	const cellCount = height * width;

	const isTrace = (cell: number): boolean => {
		const row = Math.floor(cell / width);
		const col = cell % width;

		return grid[row][col] !== '#';
	};

	const traceCells = Array.from({ length: cellCount }, (_, index) => index).filter(isTrace);

	const traceCount = traceCells.length;

	if (traceCount < 4) {
		throw new Error('A closed circuit needs at least four tiles');
	}

	// A grid graph is bipartite. A Hamiltonian cycle must alternate
	// between black and white cells, so both groups must have equal size.
	let blackCount = 0;
	let whiteCount = 0;

	for (const cell of traceCells) {
		const row = Math.floor(cell / width);
		const col = cell % width;

		if ((row + col) % 2 === 0) {
			blackCount++;
		} else {
			whiteCount++;
		}
	}

	if (blackCount !== whiteCount) {
		throw new Error('No single closed circuit is possible: unequal grid colors');
	}

	// Every potential connection is represented by one edge.
	const edges: Edge[] = [];
	const incidentEdges: number[][] = Array.from({ length: cellCount }, () => []);

	const edgeLookup = new Map<string, number>();

	function addEdge(a: number, b: number, dirA: number, dirB: number): void {
		const edgeIndex = edges.length;

		edges.push({ a, b, dirA, dirB });

		incidentEdges[a].push(edgeIndex);
		incidentEdges[b].push(edgeIndex);

		edgeLookup.set(`${a}:${dirA}`, edgeIndex);
		edgeLookup.set(`${b}:${dirB}`, edgeIndex);
	}

	for (const cell of traceCells) {
		const row = Math.floor(cell / width);
		const col = cell % width;

		// Only add right and down edges to avoid duplicates.
		for (const directionIndex of [1, 2]) {
			const direction = DIRECTIONS[directionIndex];

			const nr = row + direction.dr;
			const nc = col + direction.dc;

			if (nr < 0 || nr >= height || nc < 0 || nc >= width) {
				continue;
			}

			if (grid[nr][nc] === '#') continue;

			const neighbor = nr * width + nc;

			addEdge(cell, neighbor, direction.bit, direction.opposite);
		}
	}

	// Edge states:
	// -1 = unknown
	//  0 = disconnected
	//  1 = connected
	const initialState = new Int8Array(edges.length);
	initialState.fill(-1);

	// Apply the connections already specified in the input.
	for (const cell of traceCells) {
		const row = Math.floor(cell / width);
		const col = cell % width;
		const tile = grid[row][col];

		if (tile === '.') continue;

		const mask = SHAPES[tile as Shape];

		for (const direction of DIRECTIONS) {
			if (!isConnected(mask, direction.bit)) continue;

			const nr = row + direction.dr;
			const nc = col + direction.dc;

			if (nr < 0 || nr >= height || nc < 0 || nc >= width || grid[nr][nc] === '#') {
				throw new Error(
					`Existing trace at row ${row + 1}, column ${col + 1} ` + 'connects to an obstruction or the board boundary',
				);
			}
		}
	}

	for (let i = 0; i < edges.length; i++) {
		const edge = edges[i];

		const rowA = Math.floor(edge.a / width);
		const colA = edge.a % width;
		const rowB = Math.floor(edge.b / width);
		const colB = edge.b % width;

		const tileA = grid[rowA][colA];
		const tileB = grid[rowB][colB];

		const knownA = tileA === '.' ? null : isConnected(SHAPES[tileA as Shape], edge.dirA);

		const knownB = tileB === '.' ? null : isConnected(SHAPES[tileB as Shape], edge.dirB);

		if (knownA !== null && knownB !== null && knownA !== knownB) {
			throw new Error('Conflicting existing trace connections');
		}

		if (knownA !== null) {
			initialState[i] = knownA ? 1 : 0;
		} else if (knownB !== null) {
			initialState[i] = knownB ? 1 : 0;
		}
	}

	// Propagate degree constraints.
	function propagate(state: Int8Array): boolean {
		let changed = true;

		while (changed) {
			changed = false;

			for (const cell of traceCells) {
				let selected = 0;
				const unknown: number[] = [];

				for (const edgeIndex of incidentEdges[cell]) {
					const value = state[edgeIndex];

					if (value === 1) {
						selected++;
					} else if (value === -1) {
						unknown.push(edgeIndex);
					}
				}

				const needed = 2 - selected;

				if (needed < 0 || needed > unknown.length) {
					return false;
				}

				let forcedValue: number | null = null;

				if (needed === 0) {
					forcedValue = 0;
				} else if (needed === unknown.length) {
					forcedValue = 1;
				}

				if (forcedValue !== null) {
					for (const edgeIndex of unknown) {
						state[edgeIndex] = forcedValue;
						changed = true;
					}
				}
			}
		}

		return true;
	}

	// Check whether all cells can still be connected using
	// selected or undecided edges.
	function hasPotentialConnectivity(state: Int8Array): boolean {
		const visited = new Uint8Array(cellCount);
		const queue = [traceCells[0]];

		visited[traceCells[0]] = 1;

		for (let head = 0; head < queue.length; head++) {
			const cell = queue[head];

			for (const edgeIndex of incidentEdges[cell]) {
				if (state[edgeIndex] === 0) continue;

				const edge = edges[edgeIndex];
				const neighbor = edge.a === cell ? edge.b : edge.a;

				if (visited[neighbor]) continue;

				visited[neighbor] = 1;
				queue.push(neighbor);
			}
		}

		return queue.length === traceCount;
	}

	// Reject any already closed smaller cycle.
	function hasPrematureCycle(state: Int8Array): boolean {
		const visited = new Uint8Array(cellCount);
		const selectedDegree = new Uint8Array(cellCount);

		for (let i = 0; i < edges.length; i++) {
			if (state[i] !== 1) continue;

			selectedDegree[edges[i].a]++;
			selectedDegree[edges[i].b]++;
		}

		for (const start of traceCells) {
			if (visited[start]) continue;

			const queue = [start];
			const component: number[] = [];

			visited[start] = 1;

			for (let head = 0; head < queue.length; head++) {
				const cell = queue[head];
				component.push(cell);

				for (const edgeIndex of incidentEdges[cell]) {
					if (state[edgeIndex] !== 1) continue;

					const edge = edges[edgeIndex];
					const neighbor = edge.a === cell ? edge.b : edge.a;

					if (visited[neighbor]) continue;

					visited[neighbor] = 1;
					queue.push(neighbor);
				}
			}

			const isClosed = component.length > 0 && component.every((cell) => selectedDegree[cell] === 2);

			if (isClosed && component.length < traceCount) {
				return true;
			}
		}

		return false;
	}

	function combinationCount(n: number, k: number): number {
		if (k < 0 || k > n) return 0;

		let result = 1;

		for (let i = 1; i <= Math.min(k, n - k); i++) {
			result = (result * (n - i + 1)) / i;
		}

		return result;
	}

	function* combinations(values: number[], count: number): Generator<number[]> {
		const chosen: number[] = [];

		function* visit(start: number): Generator<number[]> {
			if (chosen.length === count) {
				yield [...chosen];
				return;
			}

			const remaining = count - chosen.length;

			for (let i = start; i <= values.length - remaining; i++) {
				chosen.push(values[i]);
				yield* visit(i + 1);
				chosen.pop();
			}
		}

		yield* visit(0);
	}

	function search(state: Int8Array): Int8Array | null {
		if (!propagate(state)) return null;

		if (!hasPotentialConnectivity(state)) return null;
		if (hasPrematureCycle(state)) return null;

		let bestUnknown: number[] | null = null;
		let bestNeeded = 0;
		let bestChoices = Number.POSITIVE_INFINITY;

		// Choose the cell with the fewest possible combinations.
		for (const cell of traceCells) {
			let selected = 0;
			const unknown: number[] = [];

			for (const edgeIndex of incidentEdges[cell]) {
				if (state[edgeIndex] === 1) {
					selected++;
				} else if (state[edgeIndex] === -1) {
					unknown.push(edgeIndex);
				}
			}

			const needed = 2 - selected;

			if (needed === 0) continue;

			const choices = combinationCount(unknown.length, needed);

			if (choices < bestChoices) {
				bestChoices = choices;
				bestUnknown = unknown;
				bestNeeded = needed;
			}
		}

		// Every cell now has exactly two selected connections.
		if (bestUnknown === null) {
			return state;
		}

		// Try every possible way of selecting the required edges.
		for (const selectedEdges of combinations(bestUnknown, bestNeeded)) {
			const nextState = new Int8Array(state);

			const selectedSet = new Set(selectedEdges);

			for (const edgeIndex of bestUnknown) {
				nextState[edgeIndex] = selectedSet.has(edgeIndex) ? 1 : 0;
			}

			const result = search(nextState);

			if (result !== null) {
				return result;
			}
		}

		return null;
	}

	const solution = search(initialState);

	if (solution === null) {
		throw new Error('No single closed circuit could be found');
	}

	// Convert the final connections into tile shapes.
	const repairedGrid = grid.map((row) => [...row]);

	for (const cell of traceCells) {
		let mask = 0;

		for (const edgeIndex of incidentEdges[cell]) {
			if (solution[edgeIndex] !== 1) continue;

			const edge = edges[edgeIndex];

			mask |= edge.a === cell ? edge.dirA : edge.dirB;
		}

		const shape = SHAPE_BY_MASK.get(mask);

		if (!shape) {
			throw new Error(`Invalid final shape at cell ${cell}`);
		}

		const row = Math.floor(cell / width);
		const col = cell % width;

		repairedGrid[row][col] = shape;
	}

	const time = calculatePrintTime(
		grid,
		repairedGrid.map((row) => row.map((tile) => (tile === '#' ? null : SHAPES[tile as Shape]))),
	);

	return {
		time,
		repairedGrid: repairedGrid.map((row) => row.join('')),
	};
}

// -----------------------------------------------------------------------------
// Printing time
// -----------------------------------------------------------------------------

function calculatePrintTime(grid: string[][], masks: (number | null)[][]): bigint {
	let total = 0n;

	for (let row = 0; row < grid.length; row++) {
		for (let col = 0; col < grid[row].length; col++) {
			const mask = masks[row][col];

			if (mask === null) continue;

			const shape = SHAPE_BY_MASK.get(mask);

			if (!shape) continue;

			const baseCost = PRINT_COST[shape];
			const positionFactor = BigInt(1 + row + 1000 * col);

			total += baseCost * positionFactor;
		}
	}

	return total;
}

// -----------------------------------------------------------------------------
// CLI
// -----------------------------------------------------------------------------

function solve(input: string, part: number): void {
	const grid = parseInput(input);

	if (part === 1) {
		const result = solvePartOne(grid);

		console.log(`Day 9 - Part 1`);
		console.log(`Answer: ${result} microseconds`);

		return;
	}

	const result = solvePartTwo(grid);

	console.log(`Day 9 - Part 2`);
	console.log(`Answer: ${result.time} microseconds`);
}

const program = new Command();

program
	.name('advent-of-code')
	.description('Advent of Code 2026 - Day 9: Peaceful Parlor')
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
	solve(input, part);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
