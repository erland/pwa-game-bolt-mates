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
	/** Is something standing on a button with this letter? Light goes by this alone, see `trace`. */
	function isHeld(board, state, id) {
		const onButton = (p) => {
			const t = tileAt(board, p);
			return t.kind === "button" && t.id === id;
		};
		const onPlate = (r, i) => {
			const t = tileAt(board, r);
			return id === "d" && t.kind === "sensor" && t.robot === i;
		};
		return state.robots.some(onButton) || state.boxes.some(onButton) || state.robots.some(onPlate);
	}
	/** A button counts as pressed when held, or when laser light reaches its receiver. */
	function isPressed(board, state, id) {
		if (id === "c" && board.tiles.some((t) => t.kind === "camera")) return !alarmed(board, state);
		if (isHeld(board, state, id)) return true;
		if (!board.tiles.some((t) => t.kind === "receiver" && t.id === id)) return false;
		return laserBeams(board, state).some((b) => {
			const t = tileAt(board, b);
			return t.kind === "receiver" && t.id === id;
		});
	}
	/** A door also stays open while something stands in it, so nothing gets crushed. */
	function isDoorOpen(board, state, p) {
		const t = tileAt(board, p);
		return t.kind === "door" && (isPressed(board, state, t.id) || occupied(state, p));
	}
	var indexOf = (board, p) => p.y * board.width + p.x;
	/**
	* Is this square at tunnel level right now? Tunnels always are, elevators while their button is
	* held. Robots only roll between squares on the same level.
	*/
	function isBelow(board, state, p) {
		const t = tileAt(board, p);
		return t.kind === "tunnel" || t.kind === "elevator" && isPressed(board, state, t.id);
	}
	var level = (board, state, a, b) => isBelow(board, state, a) === isBelow(board, state, b);
	/** The kind of a tile as it is now: a smothered fire is floor and a broken floor is a pit. */
	function kindAt(board, state, p) {
		const kind = tileAt(board, p).kind;
		if (state.frozen.includes(indexOf(board, p))) return kind === "fire" ? "floor" : "ice";
		if (kind === "hidden") return occupied(state, p) || lanternLight(board, state).some((q) => same(p, q)) ? "floor" : "pit";
		if (kind === "fire" && state.doused.includes(indexOf(board, p))) return "floor";
		if (kind === "crack" && state.broken.includes(indexOf(board, p))) return "pit";
		return kind;
	}
	/**
	* The squares that lanterns light: straight ahead of each, until a wall, a closed door or a box.
	* Like laser light, it sees only doors that are held open, not ones opened by light.
	*/
	function lanternLight(board, state) {
		const lit = [];
		state.robots.forEach((robot) => {
			if (robot.module !== "lantern" || robot.carried || robot.small || isBelow(board, state, robot)) return;
			for (let d = 1;; d++) {
				const p = step(robot, robot.dir, d);
				const t = tileAt(board, p);
				if (t.kind === "wall" || t.kind === "void" || t.kind === "emitter" || t.kind === "receiver" || t.kind === "camera" || t.kind === "radar") break;
				if (t.kind === "door" && !isHeld(board, state, t.id) && !occupied(state, p)) break;
				lit.push(p);
				if (boxAt(state, p) >= 0) break;
			}
		});
		return lit;
	}
	var CLOCKWISE = {
		up: "right",
		right: "down",
		down: "left",
		left: "up"
	};
	/** Which way a camera looks right now. */
	function cameraDir(board, state, dir) {
		return board.cameraButton && isHeld(board, state, board.cameraButton) ? CLOCKWISE[dir] : dir;
	}
	/**
	* How far each camera can see. Walls, closed doors and solid crates hide what is behind them, and
	* a crate against the lens blinds the camera.
	*/
	function cameraViews(board, state) {
		const hides = (p) => {
			const t = tileAt(board, p);
			if ([
				"wall",
				"void",
				"emitter",
				"receiver",
				"camera",
				"radar",
				"tunnel"
			].includes(t.kind)) return true;
			if (t.kind === "door" && !isHeld(board, state, t.id) && !occupied(state, p)) return true;
			const box = boxAt(state, p);
			return box >= 0 && !state.boxes[box].glass;
		};
		return board.tiles.flatMap((tile, i) => {
			if (tile.kind !== "camera") return [];
			const at = {
				x: i % board.width,
				y: Math.floor(i / board.width)
			};
			const dir = cameraDir(board, state, tile.dir);
			const blind = hides(step(at, dir));
			const lanes = [
				-1,
				0,
				1
			].map((offset) => {
				let clear = 0;
				while (!blind && clear < 4 && !hides(step(step(at, dir, clear + 1), CLOCKWISE[dir], offset))) clear++;
				return clear;
			});
			return [{
				...at,
				dir,
				lanes
			}];
		});
	}
	/** The squares the cameras watch: a strip three wide, but only one next to the lens. */
	function cameraSight(board, state) {
		return cameraViews(board, state).flatMap((view) => [
			0,
			-1,
			1
		].flatMap((offset) => {
			const from = offset === 0 ? 1 : 2;
			const count = Math.max(0, view.lanes[offset + 1] - from + 1);
			return Array.from({ length: count }, (_, i) => step(step(view, view.dir, from + i), CLOCKWISE[view.dir], offset));
		}));
	}
	/** Does any camera see a robot? Nobody is seen down in a tunnel. */
	function alarmed(board, state) {
		const sight = cameraSight(board, state);
		return state.robots.some((r) => !isBelow(board, state, r) && sight.some((p) => same(p, r)));
	}
	/** How long until the radars turn, or 0 on a level without any. The core has no clock: send 'sweep'. */
	var radarTime = (board) => board.tiles.some((t) => t.kind === "radar") ? 100 : 0;
	/** Which way an offset lies from a radar, in degrees clockwise from straight up. */
	var bearing = (dx, dy) => (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
	function radarPosts(board) {
		return board.tiles.flatMap((t, i) => t.kind === "radar" ? [{
			x: i % board.width,
			y: Math.floor(i / board.width)
		}] : []);
	}
	/**
	* Is this square within reach of a radar, and under the beam as it is after `sweep` turns (or
	* wherever the beam is, when not given)? A square counts by where its middle lies.
	*/
	function inRadar(board, p, sweep) {
		return radarPosts(board).some((at) => {
			const [dx, dy] = [p.x - at.x, p.y - at.y];
			const reach = Math.max(Math.abs(dx), Math.abs(dy));
			if (reach === 0 || reach > 3) return false;
			return sweep === void 0 || (bearing(dx, dy) - sweep * 10 + 360 + 1e-6) % 360 < 80;
		});
	}
	/**
	* The robots that the sweep catches moving: from, to or within what it watches. A small robot is
	* too little to show, and nobody shows down in a tunnel.
	*/
	function noticed(board, before, after) {
		if (!radarTime(board)) return [];
		return [0, 1].filter((i) => {
			const [from, to] = [before.robots[i], after.robots[i]];
			if (same(from, to) || !shows(board, after, to)) return false;
			return inRadar(board, from, after.sweep) || inRadar(board, to, after.sweep);
		});
	}
	var GROUND = /* @__PURE__ */ new Set([
		"floor",
		"exit",
		"button",
		"socket",
		"bench",
		"fire",
		"ice",
		"crack",
		"shrinker",
		"teleport",
		"sensor",
		"elevator",
		"tunnel",
		"belt"
	]);
	/** Can a robot of this size be on this tile, ignoring other robots and boxes? Fire lets it in. */
	function walkable(board, state, p, small = false) {
		const kind = kindAt(board, state, p);
		if (kind === "door") return isDoorOpen(board, state, p);
		if (kind === "vent") return small;
		return GROUND.has(kind);
	}
	/** Like `walkable`, but for boxes and cells, which also fit in tubes, but not in elevators or tunnels. */
	var passable = (board, state, p) => {
		const kind = kindAt(board, state, p);
		if (kind === "elevator" || kind === "tunnel") return false;
		return kind === "tube" || walkable(board, state, p);
	};
	/** Free for a robot, and for a box or cell, respectively. A power cell never goes into fire. */
	var free = (board, state, p, small = false) => walkable(board, state, p, small) && !occupied(state, p);
	var freeForBox = (board, state, p, box) => passable(board, state, p) && !occupied(state, p) && !(box.cell && kindAt(board, state, p) === "fire");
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
	/** A cracked floor falls in when something heavy leaves it. */
	function leave(board, state, p, small = false) {
		if (small || kindAt(board, state, p) !== "crack") return state;
		return {
			...state,
			broken: [...state.broken, indexOf(board, p)].sort((a, b) => a - b)
		};
	}
	/** How long a cracked floor holds a full-sized robot that stands still on it. */
	var CRACK_MS = 1500;
	/**
	* The robot that a cracked floor is about to give way under, if any. The core has no clock: whoever
	* shows the game calls `collapse` if the robot is still there after `CRACK_MS`.
	*/
	function crackingRobot(board, state) {
		if (state.lost) return null;
		const i = state.robots.findIndex((r) => !r.small && !r.carried && kindAt(board, state, r) === "crack");
		return i < 0 ? null : {
			robot: i,
			x: state.robots[i].x,
			y: state.robots[i].y
		};
	}
	/** The floor gives way under the robot that stayed too long. */
	function collapse$1(board, state) {
		const at = crackingRobot(board, state);
		if (!at) return state;
		const broken = [...state.broken, indexOf(board, at)].sort((a, b) => a - b);
		return {
			...state,
			broken,
			lost: "fall"
		};
	}
	/** The other end of a teleport, if there is room there. */
	function teleportFrom(board, state, p) {
		if (kindAt(board, state, p) !== "teleport") return null;
		const i = board.tiles.findIndex((t, n) => t.kind === "teleport" && n !== indexOf(board, p));
		const other = {
			x: i % board.width,
			y: Math.floor(i / board.width)
		};
		return occupied(state, other) ? null : other;
	}
	/** A box or cell has just arrived on its tile: fire takes a crate (and goes out), ending its journey. */
	function land(board, state, i) {
		const at = state.boxes[i];
		if (kindAt(board, state, at) !== "fire") return {
			state,
			stopped: false
		};
		const doused = [...state.doused, indexOf(board, at)].sort((a, b) => a - b);
		return {
			state: {
				...state,
				boxes: state.boxes.filter((_, n) => n !== i),
				doused
			},
			stopped: true
		};
	}
	/**
	* The pad that "Använd" would send something from: the one the robot stands on, or else one right
	* in front of it with something on it.
	*/
	function padFor(board, state, i) {
		const robot = state.robots[i];
		if (kindAt(board, state, robot) === "teleport") return robot;
		const at = step(robot, robot.dir);
		return kindAt(board, state, at) === "teleport" && occupied(state, at) ? at : null;
	}
	/** Send what is on the pad to the other one, if that is free. A rider goes with its carrier. */
	function teleport(board, state, from) {
		const to = teleportFrom(board, state, from);
		if (!to) return state;
		const box = boxAt(state, from);
		if (box >= 0) return withBox(state, box, to);
		let next = state;
		state.robots.forEach((r, i) => {
			if (same(r, from)) next = withRobot(next, i, {
				...r,
				...to
			});
		});
		return next;
	}
	/**
	* Send a box that has room in front of it one tile, and on for as long as it is on ice, or until
	* something is in the way if a piston punched it. A `followed` box has a robot coming right behind it,
	* so a cracked floor where it started does not get the chance to fall in between them.
	*/
	function sendBox(board, state, i, dir, punched, followed = false) {
		let next = state;
		for (let first = true;; first = false) {
			const from = next.boxes[i];
			const to = step(from, dir);
			if (!freeForBox(board, next, to, from)) return next;
			const landed = land(board, withBox(first && followed ? next : leave(board, next, from), i, to), i);
			next = landed.state;
			if (landed.stopped || !(punched || kindAt(board, next, to) === "ice")) return next;
		}
	}
	/** Walk onto a free tile, then slide, burn or change size, as the floor has it. */
	function walk(board, state, i, dir) {
		let next = state;
		for (;;) {
			const robot = next.robots[i];
			const to = step(robot, dir);
			next = withRobot(leave(board, next, robot, robot.small), i, {
				...robot,
				...to,
				dir
			});
			const kind = kindAt(board, next, to);
			if (kind === "fire") return {
				...next,
				lost: "fire"
			};
			if (kind === "shrinker") return withRobot(next, i, {
				...next.robots[i],
				small: !robot.small
			});
			const on = step(to, dir);
			if (kind !== "ice" || !free(board, next, on, robot.small) || !level(board, next, to, on)) return next;
		}
	}
	/** Walk one tile, pushing a single box if there is room behind it. A blocked robot only turns. */
	function move(board, state, i, dir) {
		const robot = state.robots[i];
		if (robot.carried) return state;
		const target = step(robot, dir);
		const turned = robot.dir === dir ? state : withRobot(state, i, {
			...robot,
			dir
		});
		if (!walkable(board, state, target, robot.small) || !level(board, state, robot, target) || robotAt(state, target) >= 0) return turned;
		const box = boxAt(state, target);
		let next = turned;
		if (box >= 0) {
			if (robot.small || !freeForBox(board, state, step(target, dir), state.boxes[box])) return turned;
			next = sendBox(board, next, box, dir, false, true);
		}
		next = walk(board, next, i, dir);
		const rider = next.robots[1 - i];
		if (rider.carried) next = withRobot(next, 1 - i, {
			...rider,
			x: next.robots[i].x,
			y: next.robots[i].y
		});
		return next;
	}
	/** A new direction only turns the robot, so that one can face something without driving at it. */
	function steer$1(board, state, i, dir) {
		const robot = state.robots[i];
		if (robot.carried || robot.dir === dir) return move(board, state, i, dir);
		return withRobot(state, i, {
			...robot,
			dir
		});
	}
	/**
	* The box the magnet would grab: the first one in a straight line in front of the robot.
	* The beam crosses pits but is stopped by walls, closed doors and robots.
	*/
	function magnetTarget(board, state, i) {
		const robot = state.robots[i];
		if (robot.module !== "magnet" || robot.carried || isBelow(board, state, robot)) return null;
		for (let d = 1;; d++) {
			const p = step(robot, robot.dir, d);
			const box = boxAt(state, p);
			if (box >= 0) return {
				box,
				distance: d
			};
			if (robotAt(state, p) >= 0) return null;
			if (![
				"pit",
				"hurdle",
				"vent"
			].includes(kindAt(board, state, p)) && !passable(board, state, p)) return null;
		}
	}
	/** Pull the targeted box one tile. If it is already adjacent, the robot backs away and drags it along. */
	function pull(board, state, i) {
		const target = magnetTarget(board, state, i);
		if (!target) return state;
		const robot = state.robots[i];
		const box = state.boxes[target.box];
		if (target.distance === 1) {
			const back = step(robot, robot.dir, -1);
			if (!free(board, state, back) || !level(board, state, robot, back)) return state;
			const next = withBox(leave(board, withRobot(state, i, {
				...robot,
				...back
			}), box), target.box, robot);
			return kindAt(board, next, back) === "fire" ? {
				...next,
				lost: "fire"
			} : next;
		}
		const closer = step(box, robot.dir, -1);
		if (!freeForBox(board, state, closer, box)) return state;
		return land(board, withBox(leave(board, state, box), target.box, closer), target.box).state;
	}
	/** Launch the box directly in front. It slides until the next tile is not free. */
	function punch(board, state, i) {
		const robot = state.robots[i];
		const box = boxAt(state, step(robot, robot.dir));
		return box < 0 ? state : sendBox(board, state, box, robot.dir, true);
	}
	/** Pick up the colleague in front, or put it down there. A low barrier in between is no obstacle. */
	function lift(board, state, i) {
		const robot = state.robots[i];
		const other = state.robots[1 - i];
		let at = step(robot, robot.dir);
		if (tileAt(board, at).kind === "hurdle") at = step(at, robot.dir);
		if (other.carried) {
			if (!free(board, state, at, other.small) || kindAt(board, state, at) === "fire" || isBelow(board, state, at)) return state;
			return withRobot(state, 1 - i, {
				...other,
				...at,
				carried: false
			});
		}
		if (!same(other, at) || isBelow(board, state, at)) return state;
		return withRobot(leave(board, state, other, other.small), 1 - i, {
			...other,
			x: robot.x,
			y: robot.y,
			carried: true
		});
	}
	var benchAt = (state, p) => state.benches.findIndex((b) => same(b, p));
	/** Trade modules with the bench the robot stands on. */
	function swap(state, i, bench) {
		const robot = state.robots[i];
		const offered = state.benches[bench].module;
		if (offered === robot.module) return state;
		const benches = state.benches.slice();
		benches[bench] = {
			...benches[bench],
			module: robot.module
		};
		return {
			...withRobot(state, i, {
				...robot,
				module: offered
			}),
			benches
		};
	}
	/** Is there anything for this robot's "Använd" button to do, here and now? */
	function canUse(board, state, i) {
		const robot = state.robots[i];
		if (robot.carried || isBelow(board, state, robot)) return false;
		if (padFor(board, state, i)) return true;
		if (robot.small) return false;
		return robot.module !== "none" && robot.module !== "lantern" || benchAt(state, robot) >= 0 || mirrorAhead(state, i) >= 0;
	}
	/** The mirror right in front of a robot, which "Använd" turns. */
	function mirrorAhead(state, i) {
		const at = step(state.robots[i], state.robots[i].dir);
		return state.boxes.findIndex((b) => b.mirror && same(b, at));
	}
	function turnMirror(state, box) {
		const boxes = state.boxes.slice();
		boxes[box] = {
			...boxes[box],
			mirror: boxes[box].mirror === "/" ? "\\" : "/"
		};
		return {
			...state,
			boxes
		};
	}
	var FREEZABLE = /* @__PURE__ */ new Set([
		"floor",
		"pit",
		"crack",
		"fire",
		"hidden"
	]);
	/** Freeze the floor, and any gaps in it, straight ahead. Frozen pits are bridges. */
	function freeze(board, state, i) {
		const robot = state.robots[i];
		const frozen = state.frozen.slice();
		for (let d = 1; d <= 3; d++) {
			const p = step(robot, robot.dir, d);
			if (occupied(state, p) || !FREEZABLE.has(tileAt(board, p).kind)) break;
			const n = indexOf(board, p);
			if (!frozen.includes(n)) frozen.push(n);
		}
		return frozen.length === state.frozen.length ? state : {
			...state,
			frozen: frozen.sort((a, b) => a - b)
		};
	}
	function use(board, state, i) {
		const robot = state.robots[i];
		if (robot.carried || isBelow(board, state, robot)) return state;
		const pad = padFor(board, state, i);
		if (pad) return teleport(board, state, pad);
		if (robot.small) return state;
		if (state.robots[1 - i].carried) return lift(board, state, i);
		const bench = benchAt(state, robot);
		if (bench >= 0) return swap(state, i, bench);
		const mirror = mirrorAhead(state, i);
		if (mirror >= 0) return turnMirror(state, mirror);
		switch (robot.module) {
			case "magnet": return pull(board, state, i);
			case "piston": return punch(board, state, i);
			case "lift": return lift(board, state, i);
			case "ice": return freeze(board, state, i);
			case "lantern":
			case "none": return state;
		}
	}
	var BOUNCE = {
		"/": {
			right: "up",
			left: "down",
			up: "right",
			down: "left"
		},
		"\\": {
			right: "down",
			left: "up",
			up: "left",
			down: "right"
		}
	};
	var BACK = {
		up: "down",
		down: "up",
		left: "right",
		right: "left"
	};
	var flat = (dir) => dir === "left" || dir === "right";
	/** The light from every emitter that `on` picks out. A receiver is included as the last square. */
	function trace(board, state, on) {
		const beams = [];
		board.tiles.forEach((tile, i) => {
			if (tile.kind !== "emitter" || !on(tile.blinking)) return;
			let dir = tile.dir;
			let p = step({
				x: i % board.width,
				y: Math.floor(i / board.width)
			}, dir);
			const seen = /* @__PURE__ */ new Set();
			for (;;) {
				const raw = tileAt(board, p);
				const box = boxAt(state, p);
				if (raw.kind === "wall" || raw.kind === "void" || raw.kind === "emitter" || raw.kind === "camera" || raw.kind === "radar" || raw.kind === "tunnel") return;
				if (raw.kind === "receiver") {
					beams.push({
						...p,
						horizontal: flat(dir)
					});
					return;
				}
				if (raw.kind === "door" && !isHeld(board, state, raw.id) && !occupied(state, p)) return;
				const mirror = box >= 0 ? state.boxes[box].mirror : void 0;
				if (mirror) {
					const key = `${p.x},${p.y},${dir}`;
					if (seen.has(key)) return;
					seen.add(key);
					const out = BOUNCE[mirror][dir];
					beams.push({
						...p,
						horizontal: flat(dir),
						half: BACK[dir]
					}, {
						...p,
						horizontal: flat(out),
						half: out
					});
					dir = out;
				} else {
					if (box >= 0 && !state.boxes[box].glass) return;
					beams.push({
						...p,
						horizontal: flat(dir)
					});
				}
				p = step(p, dir);
			}
		});
		return beams;
	}
	/** The tiles that laser light reaches right now. */
	function laserBeams(board, state) {
		const plate = state.robots.some((r, i) => {
			const t = tileAt(board, r);
			return t.kind === "sensor" && t.robot === i;
		});
		return trace(board, state, (blinking) => blinking ? state.lit : plate);
	}
	/** How long a blinking laser is off and on, and how long it warns before it lights up. */
	var BLINK_OFF_MS = 2e3;
	var BLINK_ON_MS = 2e3;
	/**
	* How long the blinking lasers stay as they are, or 0 on a level without any. As with cracked
	* floors, the core has no clock: whoever shows the game sends 'wait' when the time is up.
	*/
	function blinkTime(board, state) {
		if (!board.tiles.some((t) => t.kind === "emitter" && t.blinking)) return 0;
		return state.lit ? BLINK_ON_MS : BLINK_OFF_MS;
	}
	function beltsRun(board, state) {
		return !board.beltButton || isPressed(board, state, board.beltButton);
	}
	/** The time between two ticks, or 0 when there are no belts running. */
	function beltTime(board, state) {
		return board.tiles.some((t) => t.kind === "belt") && beltsRun(board, state) ? 700 : 0;
	}
	/**
	* Move everything on the belts one square, if the next one is free. Things queuing up behind each
	* other all move. Returns the same object when nothing could.
	*/
	function tick$1(board, state) {
		if (!beltTime(board, state)) return state;
		const beltUnder = (p) => {
			const t = tileAt(board, p);
			return t.kind === "belt" ? t.dir : null;
		};
		const waiting = [...state.robots.flatMap((r, i) => !r.carried && beltUnder(r) ? [{
			robot: i,
			from: {
				x: r.x,
				y: r.y
			}
		}] : []), ...state.boxes.flatMap((b, i) => beltUnder(b) ? [{
			box: i,
			from: {
				x: b.x,
				y: b.y
			}
		}] : [])];
		let next = state;
		for (let moved = true; moved && !next.lost;) {
			moved = false;
			for (let n = 0; n < waiting.length && !next.lost; n++) {
				const { robot, box, from } = waiting[n];
				const dir = beltUnder(from);
				const to = step(from, dir);
				if (robot !== void 0) {
					const r = next.robots[robot];
					if (!free(board, next, to, r.small) || !level(board, next, from, to)) continue;
					next = walk(board, next, robot, dir);
					next = withRobot(next, robot, {
						...next.robots[robot],
						dir: r.dir
					});
					const rider = next.robots[1 - robot];
					if (rider.carried) next = withRobot(next, 1 - robot, {
						...rider,
						x: next.robots[robot].x,
						y: next.robots[robot].y
					});
				} else {
					const at = next.boxes[box];
					if (!freeForBox(board, next, to, at)) continue;
					const count = next.boxes.length;
					next = sendBox(board, next, box, dir, false);
					if (next.boxes.length < count) {
						for (const w of waiting) if (w.box !== void 0 && w.box > box) w.box--;
					}
				}
				waiting.splice(n--, 1);
				moved = true;
			}
		}
		return next;
	}
	/** A robot that laser light falls on is destroyed. */
	function burn(board, state) {
		return laserBeams(board, state).some((p) => state.robots.some((r) => same(r, p) && !isBelow(board, state, r))) ? {
			...state,
			lost: "laser"
		} : state;
	}
	/** The robots that have just been destroyed, for whoever shows it happening. */
	function destroyed(board, state) {
		if (!state.lost) return [];
		if (state.lost === "radar") return state.caught ?? [];
		const beams = state.lost === "laser" ? laserBeams(board, state) : [];
		const hit = (r) => {
			if (state.lost === "fire") return kindAt(board, state, r) === "fire";
			if (state.lost === "fall") return kindAt(board, state, r) === "pit";
			return !isBelow(board, state, r) && beams.some((p) => same(r, p));
		};
		return [0, 1].filter((i) => hit(state.robots[i]));
	}
	/** A radar notices no robot that is carried, too little to show, or down in a tunnel. */
	var shows = (board, state, r) => !r.carried && !r.small && !isBelow(board, state, r);
	/** The robots that the beam has just reached standing still: heard of, but not seen. */
	function radarEchoes(board, before, after) {
		if (!radarTime(board) || after.lost) return [];
		return [0, 1].filter((i) => {
			const r = after.robots[i];
			return before.sweep !== after.sweep && same(before.robots[i], r) && shows(board, after, r) && inRadar(board, r, after.sweep) && !inRadar(board, r, before.sweep);
		});
	}
	/** Turns the beams, and catches a robot that is still rolling when one comes over it. */
	function turnRadars(board, state, turns, rolling) {
		const turned = {
			...state,
			sweep: (state.sweep + turns) % 36
		};
		const caught = rolling.filter((i) => shows(board, turned, turned.robots[i]) && inRadar(board, turned.robots[i], turned.sweep));
		return caught.length ? {
			...turned,
			lost: "radar",
			caught
		} : turned;
	}
	/** Returns the same object when nothing at all happened. */
	function apply(board, state, robot, command) {
		if (state.lost) return state;
		if (command.type === "wait") return blinkTime(board, state) ? burn(board, {
			...state,
			lit: !state.lit
		}) : state;
		if (command.type === "sweep") return radarTime(board) ? turnRadars(board, state, command.turns ?? 1, command.rolling ?? []) : state;
		const next = command.type === "tick" ? tick$1(board, state) : command.type === "move" ? move(board, state, robot, command.dir) : command.type === "steer" ? steer$1(board, state, robot, command.dir) : use(board, state, robot);
		if (next === state || next.lost) return next;
		const burnt = burn(board, next);
		const caught = burnt.lost ? [] : noticed(board, state, burnt);
		return caught.length ? {
			...burnt,
			lost: "radar",
			caught
		} : burnt;
	}
	/** The exit opens once every socket holds a power cell. Levels without sockets are always open. */
	function isExitOpen(board, state) {
		return state.boxes.filter((b) => b.cell && tileAt(board, b).kind === "socket").length === board.tiles.filter((t) => t.kind === "socket").length;
	}
	function isSolved(board, state) {
		return !state.lost && isExitOpen(board, state) && state.robots.every((r, i) => {
			const t = tileAt(board, r);
			return !r.carried && t.kind === "exit" && t.robot === i;
		});
	}
	// src/core/level.ts
	/**
	* Level legend:
	*   ' ' void    '#' wall    '.' floor    '~' pit
	*   '5' '6' exit for robot 1 or 2, one of each
	*   '1' '2' robot start    '$' box
	*   '%' power cell   '+' socket for a power cell
	*   '=' tube: boxes and cells pass through, robots do not fit
	*   '^' low barrier: only the lift reaches across   '&' workbench
	*   '!' fire   '-' ice   'x' cracked floor   'G' glass crate
	*   'm' shrinking machine   ':' vent   'o' teleport (a pair)
	*   '>' '<' 'v' 'n' laser pointing that way   '3' '4' plate that lights the lasers for robot 1 or 2
	*   '}' '{' 'W' 'M' blinking laser pointing right, left, down or up
	*   'P' 'Q' 'R' 'S' elevator lowered by button a, b, c or d   'u' tunnel
	*   '(' ')' '[' ']' conveyor belt moving left, right, up or down
	*   '/' '\\' mirror on a crate   'Y' 'Z' light receiver acting as button a or b
	*   '?' hidden floor, there only in lantern light
	*   '7' '8' '9' '0' camera looking right, left, down or up; door C is shut while one sees a robot
	*   '@' radar
	*   'a'-'d' button         'A'-'D' door opened by the button with the same letter
	*/
	function parseLevel(data) {
		const height = data.rows.length;
		const width = Math.max(...data.rows.map((r) => r.length));
		const tiles = [];
		const boxes = [];
		const starts = [];
		const benches = [];
		for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
			const c = data.rows[y][x] ?? " ";
			let tile = { kind: "floor" };
			if (c === " ") tile = { kind: "void" };
			else if (c === "#") tile = { kind: "wall" };
			else if (c === "~") tile = { kind: "pit" };
			else if (c === "5" || c === "6") tile = {
				kind: "exit",
				robot: c === "5" ? 0 : 1
			};
			else if (c >= "a" && c <= "d") tile = {
				kind: "button",
				id: c
			};
			else if (c >= "A" && c <= "D") tile = {
				kind: "door",
				id: c.toLowerCase()
			};
			else if (c >= "P" && c <= "S") tile = {
				kind: "elevator",
				id: "abcd"["PQRS".indexOf(c)]
			};
			else if (c === "u") tile = { kind: "tunnel" };
			else if (c === "(") tile = {
				kind: "belt",
				dir: "left"
			};
			else if (c === ")") tile = {
				kind: "belt",
				dir: "right"
			};
			else if (c === "[") tile = {
				kind: "belt",
				dir: "up"
			};
			else if (c === "]") tile = {
				kind: "belt",
				dir: "down"
			};
			else if (c === "Y" || c === "Z") tile = {
				kind: "receiver",
				id: c === "Y" ? "a" : "b"
			};
			else if (c === "?") tile = { kind: "hidden" };
			else if (c === "/" || c === "\\") boxes.push({
				id: boxes.length,
				x,
				y,
				cell: false,
				glass: false,
				mirror: c
			});
			else if (c === "1" || c === "2") starts[Number(c) - 1] = {
				x,
				y
			};
			else if (c === "+") tile = { kind: "socket" };
			else if (c === "=") tile = { kind: "tube" };
			else if (c === "^") tile = { kind: "hurdle" };
			else if (c === "&") {
				tile = { kind: "bench" };
				benches.push({
					x,
					y,
					module: data.benches?.[benches.length] ?? "none"
				});
			} else if (c === "$" || c === "%" || c === "G") boxes.push({
				id: boxes.length,
				x,
				y,
				cell: c === "%",
				glass: c === "G"
			});
			else if (c === "!") tile = { kind: "fire" };
			else if (c === "-") tile = { kind: "ice" };
			else if (c === "x") tile = { kind: "crack" };
			else if (c === "m") tile = { kind: "shrinker" };
			else if (c === ":") tile = { kind: "vent" };
			else if (c === "o") tile = { kind: "teleport" };
			else if (c === ">") tile = {
				kind: "emitter",
				dir: "right",
				blinking: false
			};
			else if (c === "<") tile = {
				kind: "emitter",
				dir: "left",
				blinking: false
			};
			else if (c === "v") tile = {
				kind: "emitter",
				dir: "down",
				blinking: false
			};
			else if (c === "n") tile = {
				kind: "emitter",
				dir: "up",
				blinking: false
			};
			else if (c === "}") tile = {
				kind: "emitter",
				dir: "right",
				blinking: true
			};
			else if (c === "{") tile = {
				kind: "emitter",
				dir: "left",
				blinking: true
			};
			else if (c === "W") tile = {
				kind: "emitter",
				dir: "down",
				blinking: true
			};
			else if (c === "M") tile = {
				kind: "emitter",
				dir: "up",
				blinking: true
			};
			else if (c === "7") tile = {
				kind: "camera",
				dir: "right"
			};
			else if (c === "8") tile = {
				kind: "camera",
				dir: "left"
			};
			else if (c === "9") tile = {
				kind: "camera",
				dir: "down"
			};
			else if (c === "0") tile = {
				kind: "camera",
				dir: "up"
			};
			else if (c === "@") tile = { kind: "radar" };
			else if (c === "3" || c === "4") tile = {
				kind: "sensor",
				robot: c === "3" ? 0 : 1
			};
			else if (c !== ".") throw new Error(`${data.id}: unknown tile '${c}'`);
			tiles.push(tile);
		}
		if (!starts[0] || !starts[1]) throw new Error(`${data.id}: needs both '1' and '2'`);
		const count = (kind) => tiles.filter((t) => t.kind === kind).length;
		if (count("socket") !== boxes.filter((b) => b.cell).length) throw new Error(`${data.id}: needs as many sockets '+' as power cells '%'`);
		if (benches.length !== (data.benches?.length ?? 0)) throw new Error(`${data.id}: needs one module in 'benches' per workbench '&'`);
		if (![0, 2].includes(count("teleport"))) throw new Error(`${data.id}: teleports 'o' come in pairs`);
		if (count("camera") && tiles.some((t) => (t.kind === "button" || t.kind === "elevator" || t.kind === "receiver") && t.id === "c")) throw new Error(`${data.id}: with cameras, the letter c is theirs`);
		return {
			board: {
				id: data.id,
				name: data.name,
				hint: data.hint,
				width,
				height,
				tiles,
				beltButton: data.belts,
				cameraButton: data.turns
			},
			state: {
				robots: [{
					...starts[0],
					dir: "right",
					module: data.modules[0],
					carried: false,
					small: false
				}, {
					...starts[1],
					dir: "right",
					module: data.modules[1],
					carried: false,
					small: false
				}],
				boxes,
				benches,
				doused: [],
				broken: [],
				frozen: [],
				lit: false,
				sweep: 0,
				lost: null
			}
		};
	}
	// src/core/sounds.ts
	var DEATHS = {
		fire: "dod-eld",
		laser: "dod-laser",
		fall: "dod-fall",
		radar: "dod-laser"
	};
	var moved = (a, b) => a.x !== b.x || a.y !== b.y;
	/**
	* What is heard when the game goes from one state to the next. `command` is what the robot did,
	* or null when the floor gave way by itself. 'spricka' is a countdown and is started by whoever
	* runs the clock.
	*/
	function soundsFor(board, before, after, robot = 0, command = null) {
		if (before === after) return [];
		const heard = /* @__PURE__ */ new Set();
		const was = new Map(before.boxes.map((b) => [b.id, b]));
		const boxesMoved = after.boxes.length !== before.boxes.length || after.boxes.some((b) => moved(b, was.get(b.id)));
		const robotsMoved = after.robots.filter((r, i) => !r.carried && moved(r, before.robots[i]));
		if (command?.type === "move" || command?.type === "steer") {
			if (robotsMoved.length) heard.add("kor");
			if (boxesMoved) heard.add("knuff");
		} else if (command?.type === "action") {
			const module = before.robots[robot].module;
			if (after.boxes.some((b) => b.mirror !== was.get(b.id)?.mirror) && !boxesMoved) heard.add("spegel");
			else if (after.frozen.length > before.frozen.length) heard.add("frys");
			else if (after.robots[robot].module !== module) heard.add("byte");
			else if (module === "magnet" && boxesMoved) heard.add("magnet");
			else if (module === "piston" && boxesMoved) heard.add("kolv");
		}
		if (after.robots.some((r, i) => r.carried !== before.robots[i].carried)) heard.add("lyft");
		if (board.tiles.some((t) => t.kind === "belt") && !beltsRun(board, before) && beltsRun(board, after)) heard.add("band");
		if (board.tiles.some((t, i) => {
			const p = {
				x: i % board.width,
				y: Math.floor(i / board.width)
			};
			return t.kind === "hidden" && kindAt(board, before, p) === "pit" && kindAt(board, after, p) !== "pit";
		})) heard.add("lykta");
		if (after.robots.some((r, i) => r.small !== before.robots[i].small)) heard.add("krymp");
		const jumped = (from, to) => tileAt(board, to).kind === "teleport" && Math.abs(to.x - from.x) + Math.abs(to.y - from.y) > 1;
		if (after.robots.some((r, i) => jumped(before.robots[i], r)) || after.boxes.some((b) => jumped(was.get(b.id), b))) heard.add("teleport");
		board.tiles.forEach((tile, i) => {
			const p = {
				x: i % board.width,
				y: Math.floor(i / board.width)
			};
			if (tile.kind === "door" && isDoorOpen(board, before, p) !== isDoorOpen(board, after, p)) heard.add("dorr");
			if (tile.kind === "elevator" && isBelow(board, before, p) !== isBelow(board, after, p)) heard.add(isBelow(board, after, p) ? "hiss-ner" : "hiss-upp");
		});
		const seated = (state) => state.boxes.filter((b) => b.cell && kindAt(board, state, b) === "socket").length;
		if (seated(after) > seated(before)) heard.add("uttag");
		if (!isExitOpen(board, before) && isExitOpen(board, after)) heard.add("utgang");
		if (!laserBeams(board, before).length && laserBeams(board, after).length) heard.add("laser");
		if (!alarmed(board, before) && alarmed(board, after)) heard.add("larm");
		if (radarEchoes(board, before, after).length) heard.add("eko");
		if (after.lost === "radar") heard.add("sedd");
		if (after.lost) heard.add(DEATHS[after.lost]);
		else if (after.broken.length > before.broken.length) heard.add("ras");
		if (isSolved(board, after)) heard.add("klar");
		return [...heard];
	}
	// src/core/session.ts
	/** One attempt at a level. There is no undo: a mistake is mended by starting over. */
	var Session = class {
		tutor;
		board;
		state;
		/** What the latest command or collapse sounded like. */
		sounds = [];
		/** The robots that the latest turn of the radars reached standing still. */
		echoes = [];
		initial;
		constructor(data, tutor) {
			this.tutor = tutor;
			const parsed = parseLevel(data);
			this.board = parsed.board;
			this.initial = this.state = parsed.state;
		}
		get solved() {
			return isSolved(this.board, this.state);
		}
		/** Returns true if something visibly changed. */
		command(robot, command) {
			this.sounds = [];
			this.echoes = [];
			if (this.solved) return false;
			const next = apply(this.board, this.state, robot, command);
			if (next === this.state) return false;
			this.sounds = soundsFor(this.board, this.state, next, robot, command);
			this.echoes = radarEchoes(this.board, this.state, next);
			this.tutor?.observe(this.board, this.state, next, robot, command);
			this.state = next;
			return true;
		}
		/** A cracked floor gives way; see `crackingRobot`. */
		collapse() {
			const next = collapse$1(this.board, this.state);
			this.sounds = soundsFor(this.board, this.state, next);
			this.state = next;
		}
		restart() {
			this.state = this.initial;
			this.sounds = [];
			this.echoes = [];
		}
	};
	// src/core/tutorial.ts
	/**
	* Short tips shown while playing, one at a time, until the player has done the thing or had time
	* to read it. This is the one place that names the buttons of a device: a new player cannot know
	* what "Använd" is. Level hints never do.
	*/
	var MOVE = {
		gamepad: "styrkorset eller spaken",
		remote: "klick i kanten på fjärrkontrollen",
		keyboard: "piltangenterna",
		touch: "svep från roboten, eller tryck dit den ska"
	};
	var USE = {
		gamepad: "tryck A",
		remote: "klicka i mitten",
		keyboard: "tryck mellanslag",
		touch: "tryck på roboten"
	};
	var SWITCH = {
		gamepad: "tryck X",
		remote: "tryck Spela/Paus",
		keyboard: "tryck Tab",
		touch: "tryck på den andra roboten"
	};
	/** How many commands a tip that is only to be read stays for. */
	var READ_MOVES = 10;
	/** What "Använd" would do for a robot, as far as a tip needs to know. */
	function useOf(board, state, i) {
		if (!canUse(board, state, i)) return null;
		const robot = state.robots[i];
		const dir = {
			up: [0, -1],
			down: [0, 1],
			left: [-1, 0],
			right: [1, 0]
		}[robot.dir];
		const ahead = {
			x: robot.x + dir[0],
			y: robot.y + dir[1]
		};
		if (tileAt(board, robot).kind === "teleport") return "teleport";
		if (tileAt(board, robot).kind === "bench") return "bench";
		if (state.boxes.some((b) => b.mirror && b.x === ahead.x && b.y === ahead.y)) return "mirror";
		return robot.module === "none" || robot.module === "lantern" ? null : robot.module;
	}
	var used = (id, text) => ({
		id,
		when: (c) => c.robots.some((i) => useOf(c.board, c.state, i) === id),
		text: (c) => text(c.device),
		done: (board, before, after, robot, command) => command.type === "action" && before !== after && useOf(board, before, robot) === id
	});
	var has = (kind) => (c) => c.board.tiles.some((t) => t.kind === kind);
	var read = (id, when, text) => ({
		id,
		when,
		text: () => text
	});
	var TIPS = [
		{
			id: "move",
			when: () => true,
			text: (c) => `Kör roboten: ${MOVE[c.device]}. Första trycket i en ny riktning vänder bara.`,
			done: (_, before, after) => after.robots.some((r, i) => r.x !== before.robots[i].x || r.y !== before.robots[i].y)
		},
		{
			id: "switch",
			when: (c) => !c.coop,
			text: (c) => `Ni är två robotar. Byt till den andra: ${SWITCH[c.device]}.`,
			done: () => false
		},
		read("goal", () => true, "Målet: kör varje robot till utgången med samma nummer och färg."),
		{
			id: "button",
			when: has("button"),
			text: () => "Ställ en robot på en knapp, så öppnas dörren med samma bokstav för den andra.",
			done: (board, _, after) => board.tiles.some((t) => t.kind === "button" && isPressed(board, after, t.id))
		},
		used("magnet", (d) => `Magneten drar lådan framför roboten närmare: ${USE[d]}.`),
		used("piston", (d) => `Kolven skjuter iväg lådan framför roboten: ${USE[d]}.`),
		used("lift", (d) => `Lyften tar upp kollegan framför roboten, och sätter ner den igen: ${USE[d]}.`),
		used("ice", (d) => `Isstrålen fryser golv och gropar framåt: ${USE[d]}.`),
		used("bench", (d) => `Byt modul vid arbetsbänken: ${USE[d]}.`),
		used("mirror", (d) => `Vrid spegeln: ${USE[d]}.`),
		used("teleport", (d) => `Skicka genom teleporten: ${USE[d]}.`),
		read("box", (c) => c.state.boxes.some((b) => !b.cell), "Kör mot en låda för att knuffa den, om det är ledigt bakom."),
		read("cell", (c) => c.state.boxes.some((b) => b.cell), "Knuffa varje kraftcell till ett uttag (+). Då får utgångarna ström."),
		read("fire", has("fire"), "Eld förstör en robot. En trälåda släcker den."),
		read("ice-floor", has("ice"), "På is glider allt tills något tar emot."),
		read("crack", has("crack"), "Sprucket golv rasar när en robot lämnar det, eller står kvar för länge."),
		read("laser", (c) => c.board.tiles.some((t) => t.kind === "emitter" && !t.blinking), "Lasern förstör robotar. Trälådor stoppar den."),
		read("blink", (c) => c.board.tiles.some((t) => t.kind === "emitter" && t.blinking), "Den blinkande lasern går i takt. Passera medan den är släckt."),
		read("shrinker", has("shrinker"), "Krympmaskinen gör roboten liten, så att den kommer genom smala gångar."),
		read("elevator", has("elevator"), "Hissen åker ner till tunneln medan någon står på dess knapp."),
		read("camera", has("camera"), "Så länge kameran ser en robot är dörr C stängd. En låda skymmer sikten."),
		read("radar", has("radar"), "Stå still när radarns svep går över er. En liten robot syns inte."),
		read("belt", has("belt"), "Rullbandet flyttar allt som står på det."),
		read("lantern", (c) => c.state.robots.some((r) => r.module === "lantern"), "Lyktan visar dolda golv rakt framför roboten.")
	];
	/** Which tips have been seen, and which one is showing. */
	var Tutor = class {
		seen = /* @__PURE__ */ new Set();
		showing = null;
		moves = 0;
		/** The tips seen so far, to be stored between visits. */
		get list() {
			return [...this.seen];
		}
		load(seen) {
			this.seen = new Set(seen);
			this.showing = null;
		}
		/** The tip to show now, or null. */
		tip(board, state, robots, coop, device) {
			const context = {
				board,
				state,
				robots,
				coop,
				device
			};
			const next = state.lost || isSolved(board, state) ? void 0 : TIPS.find((t) => !this.seen.has(t.id) && t.when(context));
			const id = next?.id ?? null;
			if (id !== this.showing) this.moves = 0;
			this.showing = id;
			return next ? next.text(context) : null;
		}
		/** Called after every command that changed something. */
		observe(board, before, after, robot, command) {
			for (const tip of TIPS) if (tip.done?.(board, before, after, robot, command)) this.seen.add(tip.id);
			const showing = TIPS.find((t) => t.id === this.showing);
			if (!showing || showing.done) return;
			if (command.type !== "wait" && command.type !== "tick") this.moves++;
			if (this.moves >= READ_MOVES || isSolved(board, after)) this.seen.add(showing.id);
		}
		/** The player changed which robot to steer. */
		switched() {
			this.seen.add("switch");
		}
	};
	/** The lines of "Så spelar man". */
	function howToPlay(device) {
		return [
			"Kör båda robotarna till utgången med samma nummer och färg.",
			`Kör: ${MOVE[device]}. Första trycket i en ny riktning vänder bara.`,
			`Byt robot: ${SWITCH[device]}.`,
			`Använd modul, bänk, spegel eller teleport: ${USE[device]}.`,
			"Knappar öppnar dörren med samma bokstav så länge något står på dem.",
			"Går det fel? Börja om. Ni har obegränsat med försök."
		];
	}
	// src/levels/index.ts
	var LEVELS = [
		{
			id: "01",
			name: "Hej, kollega",
			hint: "Stå på en knapp för att öppna dörren med samma bokstav.",
			modules: ["none", "none"],
			rows: [
				"###########",
				"#1..#....5#",
				"#...A..b..#",
				"#...#.....#",
				"###########",
				"#...#.....#",
				"#2a.B....6#",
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
				"#2.......A6#",
				"#.......a###",
				"#~~~~~~~~###",
				"#1.......A5#",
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
				"#....65#####",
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
				"#5A..####6##",
				"##.$.####A##",
				"#....==.a.##",
				"#.1..##.####",
				"#######2####",
				"############"
			]
		},
		{
			id: "05",
			name: "Verkstaden",
			hint: "Byt modul vid bänken. Lyften når över låga spärrar.",
			modules: ["none", "none"],
			benches: ["lift"],
			rows: [
				"###########",
				"#&.########",
				"##A###....#",
				"#1...^.%.6#",
				"#.a25#..+.#",
				"###########"
			]
		},
		{
			id: "06",
			name: "Brandvakten",
			hint: "Elden förstör en robot, men en trälåda kväver den. Kraftcellen tål ingen eld.",
			modules: ["none", "none"],
			rows: [
				"##########",
				"#1..#...5#",
				"#.$.#....#",
				"#...!.%..#",
				"#2..#..+6#",
				"##########"
			]
		},
		{
			id: "07",
			name: "Halkan",
			hint: "På isen glider allt tills det tar emot. En kollega kan ta emot.",
			modules: ["none", "none"],
			rows: [
				"##########",
				"#2.....65#",
				"######..##",
				"#1%-----.#",
				"######+###",
				"##########"
			]
		},
		{
			id: "08",
			name: "Laserljuset",
			hint: "Plattan öppnar dörr D men tänder lasern. Glas släpper igenom ljuset.",
			modules: ["none", "none"],
			rows: [
				"############",
				"##2......###",
				"##..G.$..###",
				"#>......D6##",
				"############",
				"##1..3..5###",
				"############"
			]
		},
		{
			id: "09",
			name: "Krymparen",
			hint: "Maskinen krymper en robot, eller gör den stor igen. Små kommer genom smala gångar men orkar ingenting.",
			modules: ["none", "none"],
			rows: [
				"###########",
				"#.m.#..m..#",
				"#1..:..%+5#",
				"#2..#a...##",
				"###A#######",
				"###6#######",
				"###########"
			]
		},
		{
			id: "10",
			name: "Teleporten",
			hint: "Använd på teleporten skickar dig, och vänd mot den det som står där. Andra änden måste vara ledig.",
			modules: ["none", "none"],
			rows: [
				"############",
				"#1..#.....5#",
				"#.%.#......#",
				"#..o#.o.+..#",
				"#2..#.....6#",
				"############"
			]
		},
		{
			id: "11",
			name: "Sprickorna",
			hint: "Sprucket golv håller inte för en stor robot som stannar, och rasar efter den. En liten väger nästan inget.",
			modules: ["none", "none"],
			rows: [
				"###########",
				"#1...#...6#",
				"#..%.x..+.#",
				"#2.m.#...5#",
				"###########"
			]
		},
		{
			id: "12",
			name: "Blinkljuset",
			hint: "Lasern går i takt. Rulla förbi medan den är släckt. Den flimrar till innan den tänds.",
			modules: ["none", "none"],
			rows: [
				"#############",
				"###W#####W###",
				"#1....A.b..5#",
				"###.#####.###",
				"#2...a..B..6#",
				"#############"
			]
		},
		{
			id: "13",
			name: "Hissen",
			hint: "Hissen åker ned till tunneln medan knappen med samma bokstav hålls ned, och upp igen när den släpps.",
			modules: ["none", "none"],
			rows: [
				"###########",
				"#1..###..6#",
				"#.a.###.b.#",
				"#..PuuuQ..#",
				"#.b.###.a.#",
				"#2..###..5#",
				"###########"
			]
		},
		{
			id: "14",
			name: "Spegeln",
			hint: "Använd vrider en spegel. Ljus på mottagaren räknas som en nedtryckt knapp.",
			modules: ["none", "none"],
			rows: [
				"##############",
				"#####Y########",
				"##3......#a.6#",
				"##.......A...#",
				"#>.\\.....#..5#",
				"##1.2....#####",
				"##############"
			]
		},
		{
			id: "15",
			name: "Rullbandet",
			hint: "Rullbandet går medan någon håller knappen. Det når dit ni inte kommer åt.",
			modules: ["none", "none"],
			belts: "a",
			rows: [
				"#########",
				"#1..a...#",
				"#......%#",
				"#..(((((#",
				"#2..#####",
				"#.+56####",
				"#########"
			]
		},
		{
			id: "16",
			name: "Lyktan",
			hint: "Dolda golv håller bara medan lyktan lyser på dem, eller något står på dem.",
			modules: ["lantern", "none"],
			rows: [
				"###########",
				"#1..???..5#",
				"#.#########",
				"#2..???..6#",
				"###########"
			]
		},
		{
			id: "17",
			name: "Isstrålen",
			hint: "Isstrålen fryser tre rutor framåt, också över gropar. På isen glider allt.",
			modules: ["ice", "none"],
			rows: [
				"##########",
				"#1.~~~..6#",
				"#...##..##",
				"#2%.~~~+5#",
				"##########"
			]
		},
		{
			id: "18",
			name: "Kameran",
			hint: "Så länge kameran ser en robot är dörr C stängd. Lådor skymmer sikten.",
			modules: ["none", "none"],
			rows: [
				"############",
				"######9#####",
				"#1.....#..5#",
				"#...$..C...#",
				"#2.....#..6#",
				"############"
			]
		},
		{
			id: "19",
			name: "Vakten",
			hint: "Knapp A vrider kameran. Den ena får hålla den medan den andra smyger förbi.",
			modules: ["none", "none"],
			turns: "a",
			rows: [
				"############",
				"######9#####",
				"#1.....#a.5#",
				"#......C...#",
				"#2.a...#..6#",
				"############"
			]
		},
		{
			id: "20",
			name: "Skottet",
			hint: "Kolven kan skjuta en låda dit ingen kommer åt.",
			modules: ["piston", "none"],
			rows: [
				"############",
				"#####9######",
				"#.$==..#..5#",
				"#.##...C...#",
				"#1.2...#..6#",
				"############"
			]
		},
		{
			id: "21",
			name: "Radarn",
			hint: "Stå still när svepet går över er, och rulla på när det har gått förbi.",
			modules: ["none", "none"],
			rows: [
				"#############",
				"#1.........5#",
				"#.....@.....#",
				"#2.........6#",
				"#############"
			]
		},
		{
			id: "22",
			name: "Tyst last",
			hint: "Radarn märker också den som knuffar. Flytta cellen i etapper.",
			modules: ["none", "none"],
			rows: [
				"###########",
				"#1.......5#",
				"#....@....#",
				"#2%....+.6#",
				"###########"
			]
		},
		{
			id: "23",
			name: "Smygaren",
			hint: "En liten robot är för liten för radarn. Knapparna öppnar dörren åt varandra.",
			modules: ["none", "none"],
			rows: [
				"#############",
				"#1.m.....A.5#",
				"#.....@..#..#",
				"#2......a#a6#",
				"#############"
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
	var tutor = new Tutor();
	var session = new Session(LEVELS[0], tutor);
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
				const kind = kindAt(board, state, p);
				const frozen = state.frozen.includes(i);
				if (tile.kind === "hidden" && !frozen) return {
					kind: tile.kind,
					active: kind === "floor"
				};
				if (kind === "ice") return {
					kind,
					frozen,
					bridge: tile.kind === "pit" || tile.kind === "hidden" || state.broken.includes(i)
				};
				if (tile.kind === "belt") return {
					kind: tile.kind,
					dir: tile.dir,
					active: beltsRun(board, state)
				};
				if (tile.kind === "receiver") return {
					kind: tile.kind,
					id: tile.id,
					active: laserBeams(board, state).some((b) => b.x === p.x && b.y === p.y)
				};
				if (tile.kind === "button") return {
					...tile,
					active: isPressed(board, state, tile.id)
				};
				if (tile.kind === "elevator") return {
					...tile,
					active: isBelow(board, state, p)
				};
				if (tile.kind === "door") return {
					...tile,
					active: isDoorOpen(board, state, p)
				};
				if (tile.kind === "bench") return {
					kind: tile.kind,
					module: state.benches.find((b) => b.x === p.x && b.y === p.y)?.module
				};
				if (tile.kind === "exit") return {
					...tile,
					active: isExitOpen(board, state)
				};
				if (tile.kind === "emitter") return {
					kind: tile.kind,
					dir: tile.dir,
					blinking: tile.blinking
				};
				if (tile.kind === "camera") return {
					kind: tile.kind,
					dir: cameraDir(board, state, tile.dir),
					active: alarmed(board, state)
				};
				if (tile.kind === "sensor") return {
					kind: tile.kind,
					robot: tile.robot
				};
				return { kind };
			}),
			robots: state.robots.map((robot, i) => {
				const target = magnetTarget(board, state, i);
				return {
					...robot,
					below: isBelow(board, state, robot),
					magnetDistance: target?.distance ?? null
				};
			}),
			boxes: state.boxes,
			beams: laserBeams(board, state).filter((b) => tileAt(board, b).kind !== "receiver"),
			light: lanternLight(board, state),
			cones: cameraViews(board, state),
			alarm: alarmed(board, state),
			radars: radarPosts(board),
			sweep: state.sweep,
			echoes: session.echoes,
			radarTime: radarTime(board) / 1e3,
			beltTime: beltTime(board, state) / 1e3,
			lit: state.lit,
			blinkTime: blinkTime(board, state) / 1e3,
			blinkWarn: .7,
			lost: state.lost,
			destroyed: destroyed(board, state),
			cracking: crackingRobot(board, state),
			crackTime: CRACK_MS / 1e3,
			solved: session.solved,
			sounds: session.sounds
		});
	}
	/** The tip to show, and the tips seen so far so that the app can store them. */
	function tip(active, coop, device) {
		const robots = coop ? [0, 1] : [active];
		return JSON.stringify({
			text: tutor.tip(session.board, session.state, robots, coop, device),
			seen: tutor.list
		});
	}
	/** The stored tips, as a comma separated list; an empty one shows them all again. */
	function loadTips(seen) {
		tutor.load(seen.split(",").filter(Boolean));
		return view();
	}
	function switched() {
		tutor.switched();
		return view();
	}
	function help(device) {
		return JSON.stringify(howToPlay(device));
	}
	function levels() {
		return JSON.stringify(LEVELS.map(({ name }) => name));
	}
	function load(level) {
		index = Math.max(0, Math.min(Math.trunc(level) || 0, LEVELS.length - 1));
		session = new Session(LEVELS[index], tutor);
		return view();
	}
	function command(robot, input) {
		session.command(robot, input === "action" ? { type: "action" } : {
			type: "move",
			dir: input
		});
		return view();
	}
	/** A press of a direction: turns first, unlike `command`, which the solutions in the tests use. */
	function steer(robot, dir) {
		session.command(robot, {
			type: "steer",
			dir
		});
		return view();
	}
	/** Called when the blinking lasers have been off, or on, for long enough. */
	function blink() {
		session.command(0, { type: "wait" });
		return view();
	}
	/** Called each time the radar beams are due to turn on. The tests turn them further at once. */
	function sweep(turns = 1, rolling = []) {
		session.command(0, {
			type: "sweep",
			turns,
			rolling
		});
		return view();
	}
	/** Called each time the running belts should move a step. */
	function tick() {
		session.command(0, { type: "tick" });
		return view();
	}
	/** Called when a robot has stood on a cracked floor for too long. */
	function collapse() {
		session.collapse();
		return view();
	}
	function restart() {
		session.restart();
		return view();
	}
	exports.blink = blink;
	exports.collapse = collapse;
	exports.command = command;
	exports.help = help;
	exports.levels = levels;
	exports.load = load;
	exports.loadTips = loadTips;
	exports.restart = restart;
	exports.steer = steer;
	exports.sweep = sweep;
	exports.switched = switched;
	exports.tick = tick;
	exports.tip = tip;
	return exports;
})({});
