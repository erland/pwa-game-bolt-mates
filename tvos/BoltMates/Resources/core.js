var BoltMates = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// src/core/rules.ts
	var DELTA = {
		up: {
			x: 0,
			y: -1
		},
		down: {
			x: 0,
			y: 1
		},
		left: {
			x: -1,
			y: 0
		},
		right: {
			x: 1,
			y: 0
		}
	};
	var step = (p, dir, n = 1) => ({
		x: p.x + DELTA[dir].x * n,
		y: p.y + DELTA[dir].y * n
	});
	var same = (a, b) => a.x === b.x && a.y === b.y;
	function tileAt(board, p) {
		if (p.x < 0 || p.y < 0 || p.x >= board.width || p.y >= board.height) return { kind: "void" };
		return board.tiles[p.y * board.width + p.x];
	}
	var boxAt = (state, p) => state.boxes.findIndex((b) => same(b, p));
	var robotAt = (state, p) => state.robots.findIndex((r) => same(r, p));
	var occupied = (state, p) => boxAt(state, p) >= 0 || robotAt(state, p) >= 0;
	function isPressed(board, state, id) {
		const onButton = (p) => {
			const t = tileAt(board, p);
			return t.kind === "button" && t.id === id;
		};
		return state.robots.some(onButton) || state.boxes.some(onButton);
	}
	/** A door also stays open while something stands in it, so nothing gets crushed. */
	function isDoorOpen(board, state, p) {
		const t = tileAt(board, p);
		return t.kind === "door" && (isPressed(board, state, t.id) || occupied(state, p));
	}
	/** Can a robot or box be on this tile, ignoring other robots and boxes? */
	function walkable(board, state, p) {
		const t = tileAt(board, p);
		if (t.kind === "door") return isDoorOpen(board, state, p);
		return t.kind === "floor" || t.kind === "exit" || t.kind === "button" || t.kind === "socket";
	}
	/** Like `walkable`, but for boxes and cells, which also fit in tubes. */
	var passable = (board, state, p) => tileAt(board, p).kind === "tube" || walkable(board, state, p);
	/** Free for a robot, and for a box or cell, respectively. */
	var free = (board, state, p) => walkable(board, state, p) && !occupied(state, p);
	var freeForBox = (board, state, p) => passable(board, state, p) && !occupied(state, p);
	function withRobot(state, i, robot) {
		const robots = [state.robots[0], state.robots[1]];
		robots[i] = robot;
		return {
			...state,
			robots
		};
	}
	function withBox(state, i, p) {
		const boxes = state.boxes.slice();
		boxes[i] = {
			...boxes[i],
			x: p.x,
			y: p.y
		};
		return {
			...state,
			boxes
		};
	}
	/** Walk one tile, pushing a single box if there is room behind it. A blocked robot only turns. */
	function move(board, state, i, dir) {
		const robot = state.robots[i];
		const target = step(robot, dir);
		const turned = robot.dir === dir ? state : withRobot(state, i, {
			...robot,
			dir
		});
		if (!walkable(board, state, target) || robotAt(state, target) >= 0) return turned;
		const box = boxAt(state, target);
		let next = turned;
		if (box >= 0) {
			const beyond = step(target, dir);
			if (!freeForBox(board, state, beyond)) return turned;
			next = withBox(next, box, beyond);
		}
		return withRobot(next, i, {
			...robot,
			...target,
			dir
		});
	}
	/**
	* The box the magnet would grab: the first one in a straight line in front of the robot.
	* The beam crosses pits but is stopped by walls, closed doors and robots.
	*/
	function magnetTarget(board, state, i) {
		const robot = state.robots[i];
		if (robot.module !== "magnet") return null;
		for (let d = 1;; d++) {
			const p = step(robot, robot.dir, d);
			const box = boxAt(state, p);
			if (box >= 0) return {
				box,
				distance: d
			};
			if (robotAt(state, p) >= 0) return null;
			if (tileAt(board, p).kind !== "pit" && !passable(board, state, p)) return null;
		}
	}
	/** Pull the targeted box one tile. If it is already adjacent, the robot backs away and drags it along. */
	function pull(board, state, i) {
		const target = magnetTarget(board, state, i);
		if (!target) return state;
		const robot = state.robots[i];
		const boxPos = state.boxes[target.box];
		if (target.distance === 1) {
			const back = step(robot, robot.dir, -1);
			if (!free(board, state, back)) return state;
			return withBox(withRobot(state, i, {
				...robot,
				...back
			}), target.box, {
				x: robot.x,
				y: robot.y
			});
		}
		const closer = step(boxPos, robot.dir, -1);
		if (!freeForBox(board, state, closer)) return state;
		return withBox(state, target.box, closer);
	}
	/** Launch the box directly in front. It slides until the next tile is not free. */
	function punch(board, state, i) {
		const robot = state.robots[i];
		let at = step(robot, robot.dir);
		const box = boxAt(state, at);
		if (box < 0) return state;
		let next = state;
		while (freeForBox(board, next, step(at, robot.dir))) {
			at = step(at, robot.dir);
			next = withBox(next, box, at);
		}
		return next;
	}
	function use(board, state, i) {
		switch (state.robots[i].module) {
			case "magnet": return pull(board, state, i);
			case "piston": return punch(board, state, i);
			case "none": return state;
		}
	}
	/** Returns the same object when nothing at all happened. */
	function apply(board, state, robot, command) {
		return command.type === "move" ? move(board, state, robot, command.dir) : use(board, state, robot);
	}
	/** True if anything moved. Just turning around is not worth an undo step. */
	function hasProgressed(a, b) {
		return a.robots.some((r, i) => !same(r, b.robots[i])) || a.boxes.some((p, i) => !same(p, b.boxes[i]));
	}
	/** The exit opens once every socket holds a power cell. Levels without sockets are always open. */
	function isExitOpen(board, state) {
		return state.boxes.filter((b) => b.cell && tileAt(board, b).kind === "socket").length === board.tiles.filter((t) => t.kind === "socket").length;
	}
	function isSolved(board, state) {
		return isExitOpen(board, state) && state.robots.every((r) => tileAt(board, r).kind === "exit");
	}
	// src/core/level.ts
	/**
	* Level legend:
	*   ' ' void    '#' wall    '.' floor    '~' pit    '*' exit
	*   '1' '2' robot start    '$' box
	*   '%' power cell   '+' socket for a power cell
	*   '=' tube: boxes and cells pass through, robots do not fit
	*   'a'-'d' button         'A'-'D' door opened by the button with the same letter
	*/
	function parseLevel(data) {
		const height = data.rows.length;
		const width = Math.max(...data.rows.map((r) => r.length));
		const tiles = [];
		const boxes = [];
		const starts = [];
		for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
			const c = data.rows[y][x] ?? " ";
			let tile = { kind: "floor" };
			if (c === " ") tile = { kind: "void" };
			else if (c === "#") tile = { kind: "wall" };
			else if (c === "~") tile = { kind: "pit" };
			else if (c === "*") tile = { kind: "exit" };
			else if (c >= "a" && c <= "d") tile = {
				kind: "button",
				id: c
			};
			else if (c >= "A" && c <= "D") tile = {
				kind: "door",
				id: c.toLowerCase()
			};
			else if (c === "1" || c === "2") starts[Number(c) - 1] = {
				x,
				y
			};
			else if (c === "+") tile = { kind: "socket" };
			else if (c === "=") tile = { kind: "tube" };
			else if (c === "$" || c === "%") boxes.push({
				x,
				y,
				cell: c === "%"
			});
			else if (c !== ".") throw new Error(`${data.id}: unknown tile '${c}'`);
			tiles.push(tile);
		}
		if (!starts[0] || !starts[1]) throw new Error(`${data.id}: needs both '1' and '2'`);
		const count = (kind) => tiles.filter((t) => t.kind === kind).length;
		if (count("socket") !== boxes.filter((b) => b.cell).length) throw new Error(`${data.id}: needs as many sockets '+' as power cells '%'`);
		return {
			board: {
				id: data.id,
				name: data.name,
				hint: data.hint,
				width,
				height,
				tiles
			},
			state: {
				robots: [{
					...starts[0],
					dir: "right",
					module: data.modules[0]
				}, {
					...starts[1],
					dir: "right",
					module: data.modules[1]
				}],
				boxes
			}
		};
	}
	// src/core/session.ts
	/** One attempt at a level: current state plus the undo history shared by both players. */
	var Session = class {
		board;
		state;
		initial;
		history = [];
		constructor(data) {
			const parsed = parseLevel(data);
			this.board = parsed.board;
			this.initial = this.state = parsed.state;
		}
		get solved() {
			return isSolved(this.board, this.state);
		}
		get canUndo() {
			return this.history.length > 0;
		}
		get moves() {
			return this.history.length;
		}
		/** Returns true if something visibly changed. */
		command(robot, command) {
			if (this.solved) return false;
			const next = apply(this.board, this.state, robot, command);
			if (next === this.state) return false;
			if (hasProgressed(this.state, next)) this.history.push(this.state);
			this.state = next;
			return true;
		}
		undo() {
			this.state = this.history.pop() ?? this.state;
		}
		/** Restarting is itself undoable, so a stray button press costs nothing. */
		restart() {
			if (!hasProgressed(this.initial, this.state)) return;
			this.history.push(this.state);
			this.state = this.initial;
		}
	};
	// src/levels/index.ts
	var LEVELS = [
		{
			id: "01",
			name: "Hej, kollega",
			hint: "Stå på en knapp för att öppna dörren med samma bokstav.",
			modules: ["none", "none"],
			rows: [
				"###########",
				"#1..#....*#",
				"#...A..b..#",
				"#...#.....#",
				"###########",
				"#...#.....#",
				"#2a.B....*#",
				"#...#.....#",
				"###########"
			]
		},
		{
			id: "02",
			name: "Dragkampen",
			hint: "Ställ dig under lådan och vänd dig mot den. Magneten når över gropen.",
			modules: ["magnet", "none"],
			rows: [
				"############",
				"#####$######",
				"#2.......A*#",
				"#.......a###",
				"#~~~~~~~~###",
				"#1.......A*#",
				"############"
			]
		},
		{
			id: "03",
			name: "Rörposten",
			hint: "Kolven skjuter tills det tar emot. Röret är för trångt för er, men inte för kraftcellen.",
			modules: ["magnet", "piston"],
			rows: [
				"############",
				"###%########",
				"#1.....#####",
				"#......#####",
				"#......===+#",
				"#2.....#####",
				"#....**#####",
				"############"
			]
		},
		{
			id: "04",
			name: "Stoppklossen",
			hint: "En skjuten låda stannar först när något tar emot. Det kan vara en kollega.",
			modules: ["piston", "none"],
			rows: [
				"############",
				"#*A..####*##",
				"##.$.####A##",
				"#....==.a.##",
				"#.1..##.####",
				"#######2####",
				"############"
			]
		}
	];
	// src/native/bridge.ts
	/**
	* The game core as seen by the tvOS app, which runs it in JavaScriptCore. Every function returns
	* JSON so that Swift only has to decode and draw: all rules stay on this side.
	*
	* Built to tvos/BoltMates/Resources/core.js with `npm run build:core`.
	*/
	var index = 0;
	var session = new Session(LEVELS[0]);
	function view() {
		const { board, state } = session;
		return JSON.stringify({
			index,
			name: board.name,
			hint: board.hint,
			width: board.width,
			height: board.height,
			tiles: board.tiles.map((tile, i) => {
				const p = {
					x: i % board.width,
					y: Math.floor(i / board.width)
				};
				if (tile.kind === "button") return {
					...tile,
					active: isPressed(board, state, tile.id)
				};
				if (tile.kind === "door") return {
					...tile,
					active: isDoorOpen(board, state, p)
				};
				if (tile.kind === "exit") return {
					kind: tile.kind,
					active: isExitOpen(board, state)
				};
				return { kind: tile.kind };
			}),
			robots: state.robots.map((robot, i) => {
				const target = magnetTarget(board, state, i);
				return {
					...robot,
					magnetDistance: target?.distance ?? null
				};
			}),
			boxes: state.boxes,
			solved: session.solved,
			canUndo: session.canUndo
		});
	}
	function levels() {
		return JSON.stringify(LEVELS.map(({ name }) => name));
	}
	function load(level) {
		index = Math.max(0, Math.min(Math.trunc(level) || 0, LEVELS.length - 1));
		session = new Session(LEVELS[index]);
		return view();
	}
	function command(robot, input) {
		session.command(robot, input === "action" ? { type: "action" } : {
			type: "move",
			dir: input
		});
		return view();
	}
	function undo() {
		session.undo();
		return view();
	}
	function restart() {
		session.restart();
		return view();
	}
	exports.command = command;
	exports.levels = levels;
	exports.load = load;
	exports.restart = restart;
	exports.undo = undo;
	return exports;
})({});
