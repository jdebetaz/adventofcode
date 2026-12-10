import { readFileSync } from 'node:fs';
import { Command } from 'commander';

type Region = {
	width: number;
	height: number;
	walkable: boolean[];
	neighbors: number[][];
	robots: number[];
	shelters: number[];
};

type SearchNode = {
	positions: number[];
	key: string;
	g: number;
	h: number;
	f: number;
};

const INF = 1e15;

class MinHeap<T> {
	private items: T[] = [];

	private readonly compare: (a: T, b: T) => number;

	constructor(compare: (a: T, b: T) => number) {
		this.compare = compare;
	}

	get size(): number {
		return this.items.length;
	}

	push(value: T): void {
		this.items.push(value);

		let index = this.items.length - 1;

		while (index > 0) {
			const parent = Math.floor((index - 1) / 2);

			if (this.compare(this.items[parent], value) <= 0) {
				break;
			}

			this.items[index] = this.items[parent];
			index = parent;
		}

		this.items[index] = value;
	}

	pop(): T | undefined {
		if (this.items.length === 0) return undefined;

		const result = this.items[0];
		const last = this.items.pop()!;

		if (this.items.length === 0) return result;

		let index = 0;

		while (true) {
			const left = index * 2 + 1;
			const right = left + 1;

			if (left >= this.items.length) break;

			let smallest = left;

			if (right < this.items.length && this.compare(this.items[right], this.items[left]) < 0) {
				smallest = right;
			}

			if (this.compare(last, this.items[smallest]) <= 0) {
				break;
			}

			this.items[index] = this.items[smallest];
			index = smallest;
		}

		this.items[index] = last;

		return result;
	}
}

// -----------------------------------------------------------------------------
// Parsing
// -----------------------------------------------------------------------------

function parseRegions(input: string): Region[] {
	const blocks = input
		.trim()
		.split(/\r?\n\s*\r?\n/)
		.filter((block) => block.trim().length > 0);

	return blocks.map((block, regionIndex) => {
		const rows = block.split(/\r?\n/).map((line) => line.trim());

		const height = rows.length;
		const width = rows[0].length;

		if (rows.some((row) => row.length !== width)) {
			throw new Error(`Region ${regionIndex + 1} is not rectangular`);
		}

		const walkable: boolean[] = [];
		const robots: number[] = [];
		const shelters: number[] = [];

		for (let row = 0; row < height; row++) {
			for (let col = 0; col < width; col++) {
				const tile = rows[row][col];
				const position = row * width + col;

				if (!['#', '.', '@', 'S'].includes(tile)) {
					throw new Error(`Invalid tile "${tile}"`);
				}

				walkable[position] = tile !== '#';

				if (tile === '@') robots.push(position);
				if (tile === 'S') shelters.push(position);
			}
		}

		if (robots.length !== shelters.length) {
			throw new Error(`Region ${regionIndex + 1}: ${robots.length} robots, ` + `${shelters.length} shelters`);
		}

		if (robots.length === 0) {
			throw new Error(`Region ${regionIndex + 1} has no robots`);
		}

		const neighbors: number[][] = Array.from({ length: width * height }, () => []);

		const directions = [
			[-1, 0],
			[1, 0],
			[0, -1],
			[0, 1],
		];

		for (let row = 0; row < height; row++) {
			for (let col = 0; col < width; col++) {
				const position = row * width + col;

				if (!walkable[position]) continue;

				for (const [dr, dc] of directions) {
					const nr = row + dr;
					const nc = col + dc;

					if (nr < 0 || nr >= height || nc < 0 || nc >= width) {
						continue;
					}

					const next = nr * width + nc;

					if (walkable[next]) {
						neighbors[position].push(next);
					}
				}
			}
		}

		return {
			width,
			height,
			walkable,
			neighbors,
			robots,
			shelters,
		};
	});
}

// -----------------------------------------------------------------------------
// Part One: BFS distances
// -----------------------------------------------------------------------------

function calculateDistances(region: Region, start: number): Int32Array {
	const distances = new Int32Array(region.walkable.length);
	distances.fill(-1);

	const queue = new Int32Array(region.walkable.length);

	let head = 0;
	let tail = 0;

	queue[tail++] = start;
	distances[start] = 0;

	while (head < tail) {
		const current = queue[head++];

		for (const next of region.neighbors[current]) {
			if (distances[next] !== -1) continue;

			distances[next] = distances[current] + 1;
			queue[tail++] = next;
		}
	}

	return distances;
}

// -----------------------------------------------------------------------------
// Part One: Hungarian algorithm
// -----------------------------------------------------------------------------

function minimumAssignmentCost(costs: number[][]): number {
	const n = costs.length;

	if (n === 0) return 0;

	const u = new Float64Array(n + 1);
	const v = new Float64Array(n + 1);
	const p = new Int32Array(n + 1);
	const way = new Int32Array(n + 1);

	for (let i = 1; i <= n; i++) {
		p[0] = i;

		let j0 = 0;

		const minValue = new Float64Array(n + 1);
		minValue.fill(INF);

		const used = new Uint8Array(n + 1);

		do {
			used[j0] = 1;

			const i0 = p[j0];

			let delta = INF;
			let j1 = 0;

			for (let j = 1; j <= n; j++) {
				if (used[j]) continue;

				const current = costs[i0 - 1][j - 1] - u[i0] - v[j];

				if (current < minValue[j]) {
					minValue[j] = current;
					way[j] = j0;
				}

				if (minValue[j] < delta) {
					delta = minValue[j];
					j1 = j;
				}
			}

			if (delta >= INF) return INF;

			for (let j = 0; j <= n; j++) {
				if (used[j]) {
					u[p[j]] += delta;
					v[j] -= delta;
				} else {
					minValue[j] -= delta;
				}
			}

			j0 = j1;
		} while (p[j0] !== 0);

		do {
			const j1 = way[j0];

			p[j0] = p[j1];
			j0 = j1;
		} while (j0 !== 0);
	}

	let total = 0;

	for (let j = 1; j <= n; j++) {
		const cost = costs[p[j] - 1][j - 1];

		if (cost >= INF) return INF;

		total += cost;
	}

	return total;
}

function solvePartOne(region: Region): number {
	const costs = region.robots.map((robot) => {
		const distances = calculateDistances(region, robot);

		return region.shelters.map((shelter) => {
			const distance = distances[shelter];

			return distance === -1 ? INF : distance;
		});
	});

	const result = minimumAssignmentCost(costs);

	if (!Number.isFinite(result) || result >= INF) {
		throw new Error('No valid assignment found');
	}

	return result;
}

// -----------------------------------------------------------------------------
// Part Two: Multi-source BFS heuristic
// -----------------------------------------------------------------------------

function calculateNearestShelterDistances(region: Region): Int32Array {
	const distances = new Int32Array(region.walkable.length);
	distances.fill(-1);

	const queue = new Int32Array(region.walkable.length);

	let head = 0;
	let tail = 0;

	for (const shelter of region.shelters) {
		distances[shelter] = 0;
		queue[tail++] = shelter;
	}

	while (head < tail) {
		const current = queue[head++];

		for (const next of region.neighbors[current]) {
			if (distances[next] !== -1) continue;

			distances[next] = distances[current] + 1;
			queue[tail++] = next;
		}
	}

	return distances;
}

// The maximum distance of any robot to its nearest shelter
// is an admissible lower bound for the remaining instructions.
function calculateHeuristic(positions: number[], nearestShelter: Int32Array): number {
	let result = 0;

	for (const position of positions) {
		const distance = nearestShelter[position];

		if (distance === -1) return INF;

		result = Math.max(result, distance);
	}

	return result;
}

// -----------------------------------------------------------------------------
// Part Two: Broadcast movement
// -----------------------------------------------------------------------------

type Direction = {
	dr: number;
	dc: number;
	order: (a: number, b: number) => number;
};

function createDirections(width: number): Direction[] {
	return [
		{
			dr: -1,
			dc: 0,
			order: (a, b) => Math.floor(a / width) - Math.floor(b / width),
		},
		{
			dr: 1,
			dc: 0,
			order: (a, b) => Math.floor(b / width) - Math.floor(a / width),
		},
		{
			dr: 0,
			dc: -1,
			order: (a, b) => (a % width) - (b % width),
		},
		{
			dr: 0,
			dc: 1,
			order: (a, b) => (b % width) - (a % width),
		},
	];
}

function broadcastMove(positions: number[], region: Region, direction: Direction): number[] {
	// Process robots in the direction of movement, frontmost first.
	// This allows a robot to enter a tile vacated by another robot,
	// while preventing collisions with robots that cannot move.
	const ordered = [...positions].sort(direction.order);

	const occupied = new Set(positions);

	for (let i = 0; i < ordered.length; i++) {
		const current = ordered[i];

		const row = Math.floor(current / region.width);
		const col = current % region.width;

		const nr = row + direction.dr;
		const nc = col + direction.dc;

		if (nr < 0 || nr >= region.height || nc < 0 || nc >= region.width) {
			continue;
		}

		const next = nr * region.width + nc;

		if (!region.walkable[next]) continue;

		occupied.delete(current);

		if (occupied.has(next)) {
			occupied.add(current);
			continue;
		}

		ordered[i] = next;
		occupied.add(next);
	}

	return ordered.sort((a, b) => a - b);
}

// -----------------------------------------------------------------------------
// Part Two: A* search
// -----------------------------------------------------------------------------

function solvePartTwo(region: Region): number {
	const nearestShelter = calculateNearestShelterDistances(region);

	const shelterSet = new Set(region.shelters);

	const directions = createDirections(region.width);

	const initialPositions = [...region.robots].sort((a, b) => a - b);

	const stateKey = (positions: number[]): string => positions.join(',');

	function isGoal(positions: number[]): boolean {
		return positions.every((position) => shelterSet.has(position));
	}

	const initialH = calculateHeuristic(initialPositions, nearestShelter);

	if (initialH >= INF) {
		throw new Error('A robot cannot reach any shelter');
	}

	const initialKey = stateKey(initialPositions);

	const open = new MinHeap<SearchNode>((a, b) => a.f - b.f || b.g - a.g);

	const bestCost = new Map<string, number>();

	bestCost.set(initialKey, 0);

	open.push({
		positions: initialPositions,
		key: initialKey,
		g: 0,
		h: initialH,
		f: initialH,
	});

	let explored = 0;

	while (open.size > 0) {
		const current = open.pop()!;

		if (bestCost.get(current.key) !== current.g) {
			continue;
		}

		if (isGoal(current.positions)) {
			console.log(`  Explored ${explored.toLocaleString()} states`);

			return current.g;
		}

		explored++;

		if (explored % 100_000 === 0) {
			console.log(
				`  Explored ${explored.toLocaleString()} states, ` +
					`depth ${current.g}, frontier ${open.size.toLocaleString()}`,
			);
		}

		for (const direction of directions) {
			const nextPositions = broadcastMove(current.positions, region, direction);

			const nextKey = stateKey(nextPositions);
			const nextG = current.g + 1;

			if (nextG >= (bestCost.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
				continue;
			}

			const nextH = calculateHeuristic(nextPositions, nearestShelter);

			if (nextH >= INF) continue;

			bestCost.set(nextKey, nextG);

			open.push({
				positions: nextPositions,
				key: nextKey,
				g: nextG,
				h: nextH,
				f: nextG + nextH,
			});
		}
	}

	throw new Error('No valid broadcast sequence found');
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

function solve(
	input: string,
	part: number,
): {
	regionResults: number[];
	product: bigint;
} {
	const regions = parseRegions(input);

	const regionResults = regions.map((region, index) => {
		console.log(`Solving region ${index + 1}...`);

		const result = part === 1 ? solvePartOne(region) : solvePartTwo(region);

		console.log(`Region ${index + 1}: ${result} instructions`);

		return result;
	});

	const product = regionResults.reduce((result, value) => result * BigInt(value), 1n);

	return { regionResults, product };
}

// -----------------------------------------------------------------------------
// CLI
// -----------------------------------------------------------------------------

const program = new Command();

program
	.name('advent-of-code')
	.description('Advent of Code 2026 - Day 10: Icy Expanse')
	.requiredOption('-p, --part <number>', 'Puzzle part (1 or 2)', (value: string) => {
		const part = Number(value);

		if (part !== 1 && part !== 2) {
			throw new Error('Part must be either 1 or 2');
		}

		return part;
	});

program.parse(process.argv);

const { part } = program.opts<{ part: number }>();

try {
	const input = readFileSync('input.txt', 'utf-8');

	const result = solve(input, part);

	console.log('');
	console.log(`Day 10 - Part ${part}`);
	console.log('');
	console.log(`Answer: ${result.product}`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
