"use strict";

/**
 * X-Cross trainer: cube model + white x-cross solver.
 *
 * Geometry convention (the "held frame"): U=+y, D=-y, R=+x, L=-x, F=+z, B=-z.
 * A sticker is described by the position of its cubie (x, y, z in -1..1) and
 * its outward normal. Every move (face, slice, wide, rotation) is a quarter
 * turn of a set of layers around an axis, so the same description drives the
 * solver, the move-by-move analysis and the 3D renderer.
 */
var xcsolver = (function() {

	var FACES = "URFDLB";
	var NORMALS = [
		[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]
	];
	// colors by face in the scramble orientation: white up, green front
	var COLOR_OF_FACE = ['W', 'R', 'G', 'Y', 'O', 'B'];
	var COLOR_NAME = {
		'W': 'white', 'Y': 'yellow', 'G': 'green', 'B': 'blue', 'R': 'red', 'O': 'orange'
	};

	// move definitions: axis (0=x, 1=y, 2=z), layers along that axis, and the
	// direction (dir=1: clockwise looking from the positive end of the axis towards the origin)
	var MOVE_DEF = {
		'U': [1, [1], 1], 'D': [1, [-1], -1], 'E': [1, [0], -1],
		'R': [0, [1], 1], 'L': [0, [-1], -1], 'M': [0, [0], -1],
		'F': [2, [1], 1], 'B': [2, [-1], -1], 'S': [2, [0], 1],
		'u': [1, [1, 0], 1], 'd': [1, [-1, 0], -1],
		'r': [0, [1, 0], 1], 'l': [0, [-1, 0], -1],
		'f': [2, [1, 0], 1], 'b': [2, [-1, 0], -1],
		'x': [0, [-1, 0, 1], 1], 'y': [1, [-1, 0, 1], 1], 'z': [2, [-1, 0, 1], 1]
	};

	/**
	 * rotate vector v a quarter turn around axis; dir=1 is clockwise when
	 * looking from the positive end of the axis (i.e. the way R, U, F turn)
	 */
	function rot(v, axis, dir) {
		var a = (axis + 1) % 3;
		var b = (axis + 2) % 3;
		var r = [v[0], v[1], v[2]];
		// clockwise seen from +axis == negative mathematical rotation
		r[a] = dir * v[b];
		r[b] = -dir * v[a];
		return r;
	}

	function parseMove(str) {
		var m = /^([URFDLBEMSxyz]|[urfdlb])(w?)(2|')?$/.exec(str);
		if (!m) {
			return null;
		}
		var base = m[1];
		if (m[2] == 'w') {
			base = base.toLowerCase();
		}
		var def = MOVE_DEF[base];
		var pow = m[3] == '2' ? 2 : m[3] == "'" ? 3 : 1;
		return {
			str: str,
			base: base,
			axis: def[0],
			layers: def[1],
			dir: def[2],
			pow: pow
		};
	}

	function parseAlg(str) {
		var ret = [];
		var toks = (str || '').replace(/\/\/.*$/gm, '').split(/\s+/);
		for (var i = 0; i < toks.length; i++) {
			if (!toks[i]) {
				continue;
			}
			var mv = parseMove(toks[i]);
			if (mv) {
				ret.push(mv);
			}
		}
		return ret;
	}

	function inLayers(mv, p) {
		return mv.layers.indexOf(p[mv.axis]) != -1;
	}

	// ---- sticker-level cube state (used for display and piece tracking) ----

	function Cube() {
		this.st = [];
		for (var f = 0; f < 6; f++) {
			var n = NORMALS[f];
			var ax = n[0] != 0 ? 0 : n[1] != 0 ? 1 : 2;
			var a = (ax + 1) % 3;
			var b = (ax + 2) % 3;
			for (var i = -1; i <= 1; i++) {
				for (var j = -1; j <= 1; j++) {
					var p = [0, 0, 0];
					p[ax] = n[ax];
					p[a] = i;
					p[b] = j;
					this.st.push({
						p: p,
						n: n.slice(),
						c: COLOR_OF_FACE[f],
						home: p.slice()
					});
				}
			}
		}
	}

	Cube.prototype.clone = function() {
		var ret = new Cube();
		for (var i = 0; i < 54; i++) {
			var s = this.st[i];
			ret.st[i] = {
				p: s.p.slice(),
				n: s.n.slice(),
				c: s.c,
				home: s.home
			};
		}
		return ret;
	};

	Cube.prototype.move = function(mv) {
		if (typeof mv == 'string') {
			mv = parseMove(mv);
		}
		for (var k = 0; k < mv.pow; k++) {
			for (var i = 0; i < 54; i++) {
				var s = this.st[i];
				if (inLayers(mv, s.p)) {
					s.p = rot(s.p, mv.axis, mv.dir);
					s.n = rot(s.n, mv.axis, mv.dir);
				}
			}
		}
		return this;
	};

	Cube.prototype.apply = function(alg) {
		var mvs = typeof alg == 'string' ? parseAlg(alg) : alg;
		for (var i = 0; i < mvs.length; i++) {
			this.move(mvs[i]);
		}
		return this;
	};

	Cube.prototype.centerColor = function(face) {
		var n = NORMALS[face];
		for (var i = 0; i < 54; i++) {
			var s = this.st[i];
			if (s.p[0] == n[0] && s.p[1] == n[1] && s.p[2] == n[2]) {
				return s.c;
			}
		}
	};

	/** stickers of the cubie holding exactly the given set of colors */
	Cube.prototype.findPiece = function(colors) {
		var groups = {};
		for (var i = 0; i < 54; i++) {
			var s = this.st[i];
			var key = s.home.join(',');
			(groups[key] = groups[key] || []).push(s);
		}
		var want = colors.split('').sort().join('');
		for (var key in groups) {
			var have = groups[key].map(function(s) { return s.c; }).sort().join('');
			if (have == want) {
				return groups[key];
			}
		}
		return null;
	};

	function normalFace(n) {
		for (var f = 0; f < 6; f++) {
			if (NORMALS[f][0] == n[0] && NORMALS[f][1] == n[1] && NORMALS[f][2] == n[2]) {
				return f;
			}
		}
		return -1;
	}

	/** position name of a cubie, e.g. "UFR", in canonical face order */
	function posName(p) {
		var ret = '';
		if (p[1] == 1) ret += 'U';
		if (p[1] == -1) ret += 'D';
		if (p[2] == 1) ret += 'F';
		if (p[2] == -1) ret += 'B';
		if (p[0] == 1) ret += 'R';
		if (p[0] == -1) ret += 'L';
		return ret;
	}

	// ---- solver coordinates: one sticker slot out of 24 for edges / corners ----

	var edgeSlots = []; // [p, n]
	var cornSlots = [];
	var edgeSlotIdx = {};
	var cornSlotIdx = {};
	var HTM = []; // 18 face turns as strings
	var edgeMv = []; // [move][slot]
	var cornMv = [];
	var tablesReady = false;

	function slotKey(p, n) {
		return p.join(',') + '|' + n.join(',');
	}

	function initTables() {
		if (tablesReady) {
			return;
		}
		tablesReady = true;
		var c = new Cube();
		for (var i = 0; i < 54; i++) {
			var s = c.st[i];
			var nz = Math.abs(s.p[0]) + Math.abs(s.p[1]) + Math.abs(s.p[2]);
			if (nz == 2) {
				edgeSlotIdx[slotKey(s.p, s.n)] = edgeSlots.length;
				edgeSlots.push([s.p, s.n]);
			} else if (nz == 3) {
				cornSlotIdx[slotKey(s.p, s.n)] = cornSlots.length;
				cornSlots.push([s.p, s.n]);
			}
		}
		for (var f = 0; f < 6; f++) {
			for (var pw = 0; pw < 3; pw++) {
				HTM.push(FACES[f] + ['', '2', "'"][pw]);
			}
		}
		for (var m = 0; m < 18; m++) {
			var mv = parseMove(HTM[m]);
			edgeMv[m] = slotTable(edgeSlots, edgeSlotIdx, mv);
			cornMv[m] = slotTable(cornSlots, cornSlotIdx, mv);
		}
	}

	function slotTable(slots, idx, mv) {
		var ret = [];
		for (var i = 0; i < 24; i++) {
			var p = slots[i][0];
			var n = slots[i][1];
			if (inLayers(mv, p)) {
				for (var k = 0; k < mv.pow; k++) {
					p = rot(p, mv.axis, mv.dir);
					n = rot(n, mv.axis, mv.dir);
				}
			}
			ret[i] = idx[slotKey(p, n)];
		}
		return ret;
	}

	function edgeSlotOf(p, n) {
		return edgeSlotIdx[slotKey(p, n)];
	}

	function cornSlotOf(p, n) {
		return cornSlotIdx[slotKey(p, n)];
	}

	// side faces in clockwise order seen from above: F, L, B, R
	var SIDE_FACES = [2, 4, 5, 1];
	// f2l slots: [faceA, faceB], named by position
	var SLOTS = [
		{ name: 'FR', faces: [2, 1] },
		{ name: 'FL', faces: [2, 4] },
		{ name: 'BL', faces: [5, 4] },
		{ name: 'BR', faces: [5, 1] }
	];

	function addv(a, b) {
		return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
	}

	// goal sticker slots, in the held frame (white on D)
	function crossGoal(face) { // white sticker of the cross edge under side face `face`
		return edgeSlotOf(addv(NORMALS[3], NORMALS[face]), NORMALS[3]);
	}

	function cornGoal(slot) { // white sticker of the slot corner
		var fs = SLOTS[slot].faces;
		return cornSlotOf(addv(addv(NORMALS[3], NORMALS[fs[0]]), NORMALS[fs[1]]), NORMALS[3]);
	}

	function edgeGoal(slot) { // sticker of the slot edge on faces[0]
		var fs = SLOTS[slot].faces;
		return edgeSlotOf(addv(NORMALS[fs[0]], NORMALS[fs[1]]), NORMALS[fs[0]]);
	}

	// ---- pruning tables ----

	var crossPrun = null; // 4 cross edges (F, L, B, R order)
	var pairPrun = []; // [slot][0|1]: corner, edge and two cross edges

	function bfs4(goal, moveFns) {
		// generic BFS over 4 coordinates with 24 values each
		var N = 24 * 24 * 24 * 24;
		var prun = new Int8Array(N);
		for (var i = 0; i < N; i++) {
			prun[i] = -1;
		}
		var start = goal[0] + 24 * (goal[1] + 24 * (goal[2] + 24 * goal[3]));
		prun[start] = 0;
		var cur = [start];
		var depth = 0;
		while (cur.length > 0) {
			var next = [];
			for (var i = 0; i < cur.length; i++) {
				var q = cur[i];
				var a = q % 24;
				var b = ~~(q / 24) % 24;
				var c = ~~(q / 576) % 24;
				var d = ~~(q / 13824);
				for (var m = 0; m < 18; m++) {
					var nq = moveFns[0][m][a] + 24 * (moveFns[1][m][b] + 24 * (moveFns[2][m][c] + 24 * moveFns[3][m][d]));
					if (prun[nq] == -1) {
						prun[nq] = depth + 1;
						next.push(nq);
					}
				}
			}
			cur = next;
			depth++;
		}
		return prun;
	}

	function getCrossPrun() {
		if (!crossPrun) {
			initTables();
			crossPrun = bfs4(SIDE_FACES.map(crossGoal), [edgeMv, edgeMv, edgeMv, edgeMv]);
		}
		return crossPrun;
	}

	function getPairPrun(slot) {
		if (!pairPrun[slot]) {
			initTables();
			var fs = SLOTS[slot].faces;
			var others = SIDE_FACES.filter(function(f) { return fs.indexOf(f) == -1; });
			pairPrun[slot] = [
				bfs4([cornGoal(slot), edgeGoal(slot), crossGoal(fs[0]), crossGoal(fs[1])], [cornMv, edgeMv, edgeMv, edgeMv]),
				bfs4([cornGoal(slot), edgeGoal(slot), crossGoal(others[0]), crossGoal(others[1])], [cornMv, edgeMv, edgeMv, edgeMv]),
				others
			];
		}
		return pairPrun[slot];
	}

	// ---- extracting solver coordinates from a held-frame cube ----

	/**
	 * cube: Cube in the held frame (white center on D).
	 * returns {cross: [4 edge slots, order F L B R], corner: [per slot], edge: [per slot], info}
	 */
	function getCoords(cube) {
		initTables();
		var down = cube.centerColor(3);
		var ret = {
			cross: [],
			corner: [],
			edge: [],
			sideColors: []
		};
		for (var i = 0; i < 4; i++) {
			var col = cube.centerColor(SIDE_FACES[i]);
			ret.sideColors[i] = col;
			var piece = cube.findPiece(down + col);
			for (var j = 0; j < 2; j++) {
				if (piece[j].c == down) {
					ret.cross[i] = edgeSlotOf(piece[j].p, piece[j].n);
				}
			}
		}
		for (var s = 0; s < 4; s++) {
			var ca = cube.centerColor(SLOTS[s].faces[0]);
			var cb = cube.centerColor(SLOTS[s].faces[1]);
			var corn = cube.findPiece(down + ca + cb);
			for (var j = 0; j < 3; j++) {
				if (corn[j].c == down) {
					ret.corner[s] = cornSlotOf(corn[j].p, corn[j].n);
				}
			}
			var edge = cube.findPiece(ca + cb);
			for (var j = 0; j < 2; j++) {
				if (edge[j].c == ca) {
					ret.edge[s] = edgeSlotOf(edge[j].p, edge[j].n);
				}
			}
		}
		return ret;
	}

	// ---- IDA* searches ----

	/**
	 * all cross solutions with length <= optimal + extra (capped)
	 */
	function solveCross(coords, extra, cap) {
		var prun = getCrossPrun();
		var e = coords.cross;
		var sols = [];
		var path = [];

		function h(a, b, c, d) {
			return prun[a + 24 * (b + 24 * (c + 24 * d))];
		}

		function search(a, b, c, d, depth, lastFace) {
			var hv = h(a, b, c, d);
			if (hv > depth) {
				return;
			}
			if (depth == 0) {
				sols.push(path.slice());
				return;
			}
			if (hv == 0 && depth > 0 && path.length > 0) {
				// solved early: longer solutions through a solved state are not interesting
				return;
			}
			for (var m = 0; m < 18 && sols.length < cap; m++) {
				var face = ~~(m / 3);
				if (face == lastFace || (face == lastFace - 3)) {
					continue;
				}
				path.push(m);
				search(edgeMv[m][a], edgeMv[m][b], edgeMv[m][c], edgeMv[m][d], depth - 1, face);
				path.pop();
			}
		}
		var opt = h(e[0], e[1], e[2], e[3]);
		for (var len = opt; len <= opt + extra && sols.length < cap; len++) {
			search(e[0], e[1], e[2], e[3], len, -1);
		}
		return {
			opt: opt,
			sols: sols
		};
	}

	/**
	 * x-cross for one slot: all solutions with optimal <= length <= maxLen (capped).
	 * allowedMask: bitmask of allowed faces (bit f for face index in URFDLB)
	 */
	function solveXCross(coords, slot, extra, cap, hardMax, allowedMask) {
		var cprun = getCrossPrun();
		var pp = getPairPrun(slot);
		var p0 = pp[0];
		var p1 = pp[1];
		var fs = SLOTS[slot].faces;
		var idx = function(f) { return SIDE_FACES.indexOf(f); };
		var iA = idx(fs[0]);
		var iB = idx(fs[1]);
		var iC = idx(pp[2][0]);
		var iD = idx(pp[2][1]);
		var e = coords.cross.slice();
		var sols = [];
		var path = [];
		var nodes = 0;
		allowedMask = allowedMask === undefined ? 63 : allowedMask;

		function h(e, cn, ed) {
			var v = cprun[e[0] + 24 * (e[1] + 24 * (e[2] + 24 * e[3]))];
			var w = p0[cn + 24 * (ed + 24 * (e[iA] + 24 * e[iB]))];
			if (w > v) v = w;
			w = p1[cn + 24 * (ed + 24 * (e[iC] + 24 * e[iD]))];
			return w > v ? w : v;
		}

		function search(e0, e1, e2, e3, cn, ed, depth, lastFace) {
			nodes++;
			var ee = [e0, e1, e2, e3];
			var hv = h(ee, cn, ed);
			if (hv > depth) {
				return;
			}
			if (depth == 0) {
				sols.push(path.slice());
				return;
			}
			if (hv == 0) {
				return;
			}
			for (var m = 0; m < 18 && sols.length < cap; m++) {
				var face = ~~(m / 3);
				if (face == lastFace || (face == lastFace - 3) || !(allowedMask >> face & 1)) {
					continue;
				}
				path.push(m);
				var em = edgeMv[m];
				search(em[e0], em[e1], em[e2], em[e3], cornMv[m][cn], em[ed], depth - 1, face);
				path.pop();
			}
		}
		var cn = coords.corner[slot];
		var ed = coords.edge[slot];
		var opt = h(e, cn, ed);
		var found = -1;
		for (var len = opt; len <= hardMax && sols.length < cap; len++) {
			search(e[0], e[1], e[2], e[3], cn, ed, len, -1);
			if (sols.length > 0 && found == -1) {
				found = len;
			}
			if (found != -1 && len >= found + extra) {
				break;
			}
		}
		return {
			opt: found,
			sols: sols,
			nodes: nodes
		};
	}

	// ---- ergonomics ----

	// relabel a face under a y rotation of the solver's grip: after "y", the
	// face that was F is now L, R->F, B->R, L->B
	var Y_MAP = { 'F': 'L', 'L': 'B', 'B': 'R', 'R': 'F', 'U': 'U', 'D': 'D' };

	function relabel(moveStr, yTurns) {
		var f = moveStr[0];
		for (var i = 0; i < yTurns; i++) {
			f = Y_MAP[f];
		}
		return f + moveStr.substring(1);
	}

	var MOVE_COST = {
		'R': 1.0, "R'": 1.0, 'R2': 1.35,
		'U': 1.0, "U'": 1.0, 'U2': 1.25,
		'F': 1.3, "F'": 1.3, 'F2': 1.8,
		'D': 1.2, "D'": 1.2, 'D2': 1.55,
		'L': 1.15, "L'": 1.15, 'L2': 1.5,
		'B': 2.1, "B'": 2.1, 'B2': 2.6
	};

	function algCost(moves) {
		var cost = 0;
		for (var i = 0; i < moves.length; i++) {
			cost += MOVE_COST[moves[i]];
			if (i > 0) {
				var a = moves[i - 1][0];
				var b = moves[i][0];
				// awkward hand-offs: F<->B and anything into B needs a regrip
				if ((a == 'F' && b == 'B') || (a == 'B' && b == 'F')) {
					cost += 0.5;
				}
				if ((a == 'L' && b == 'B') || (a == 'B' && b == 'L')) {
					cost += 0.25;
				}
			}
		}
		return cost;
	}

	// ---- public: full analysis of a scramble ----

	// rotation applied after scrambling (white top, green front) to reach each
	// held frame, indexed by y turns relative to "z2"
	var ORIENTATIONS = [
		{ rot: 'z2', front: 'G' },
		{ rot: "z2 y", front: 'O' },
		{ rot: 'x2', front: 'B' },
		{ rot: "z2 y'", front: 'R' }
	];

	var ROT_FALLBACK = null;

	/**
	 * the whole-cube rotation that turns the scrambled cube into held frame
	 * `ori` (white on the bottom, ORIENTATIONS[ori].front in front). For normal
	 * scrambles this is ORIENTATIONS[ori].rot; scrambles that contain rotations
	 * or wide moves get whatever rotation is needed.
	 */
	function holdRotation(scrambled, ori) {
		var want = ORIENTATIONS[ori].front;
		if (!ROT_FALLBACK) {
			ROT_FALLBACK = [];
			var a = ['', 'x', 'x2', "x'", 'z', "z'"];
			var b = ['', 'y', 'y2', "y'"];
			for (var i = 0; i < 6; i++) {
				for (var j = 0; j < 4; j++) {
					ROT_FALLBACK.push((a[i] + ' ' + b[j]).replace(/^ | $/g, ''));
				}
			}
		}
		var tries = [ORIENTATIONS[ori].rot].concat(ROT_FALLBACK);
		for (var i = 0; i < tries.length; i++) {
			var c = scrambled.clone().apply(tries[i]);
			if (c.centerColor(3) == 'W' && c.centerColor(2) == want) {
				return tries[i];
			}
		}
		return ORIENTATIONS[ori].rot;
	}

	function heldCube(scramble, ori) {
		var cube = new Cube();
		cube.apply(scramble);
		cube.apply(holdRotation(cube, ori));
		return cube;
	}

	/**
	 * scramble: string, applied with white on top and green in front
	 * opts.front: 'auto' or one of 'G','O','B','R' (color facing the solver, white on bottom)
	 * returns candidates sorted by ergonomic cost, plus cross info
	 */
	function analyze(scramble, opts) {
		opts = opts || {};
		initTables();
		var base = heldCube(scramble, 0); // z2: white down, green front
		var coords = getCoords(base);
		var cross = solveCross(coords, 0, 40);
		var cands = [];
		var bestLen = 99;
		var perSlot = [];
		for (var s = 0; s < 4; s++) {
			var res = solveXCross(coords, s, 1, 400, 12);
			perSlot[s] = res;
			if (res.opt != -1 && res.opt < bestLen) {
				bestLen = res.opt;
			}
		}
		for (var s = 0; s < 4; s++) {
			var res = perSlot[s];
			for (var i = 0; i < res.sols.length; i++) {
				var mv = res.sols[i].map(function(m) { return HTM[m]; });
				for (var o = 0; o < 4; o++) {
					if (opts.front && opts.front != 'auto' && ORIENTATIONS[o].front != opts.front) {
						continue;
					}
					var rel = mv.map(function(m) { return relabel(m, o); });
					cands.push({
						slot: s,
						pair: [base.centerColor(SLOTS[s].faces[0]), base.centerColor(SLOTS[s].faces[1])],
						ori: o,
						moves: rel,
						len: rel.length,
						slotOpt: res.opt,
						cost: algCost(rel)
					});
				}
			}
		}
		cands.sort(function(a, b) {
			return a.cost - b.cost || a.len - b.len;
		});
		return {
			scramble: scramble,
			crossOpt: cross.opt,
			crossSols: cross.sols.map(function(sol) { return sol.map(function(m) { return HTM[m]; }); }),
			bestLen: bestLen,
			slotOpt: perSlot.map(function(r) { return r.opt; }),
			slotPairs: SLOTS.map(function(sl) { return [base.centerColor(sl.faces[0]), base.centerColor(sl.faces[1])]; }),
			cands: cands
		};
	}

	/** the best candidate for every (slot) so the UI can offer alternatives */
	function bestPerSlot(analysis) {
		var ret = [];
		for (var i = 0; i < analysis.cands.length; i++) {
			var c = analysis.cands[i];
			if (!ret[c.slot]) {
				ret[c.slot] = c;
			}
		}
		return ret;
	}

	/**
	 * "cross first, then the pair" baseline in a given orientation: the best
	 * optimal cross followed by the shortest insertion of the same pair without
	 * D moves. Used to show how many moves the x-cross saves.
	 */
	function crossThenPair(scramble, ori, slotColors) {
		initTables();
		var best = null;
		var cube0 = heldCube(scramble, ori);
		var coords0 = getCoords(cube0);
		var cross = solveCross(coords0, 0, 12);
		for (var i = 0; i < cross.sols.length; i++) {
			var cmv = cross.sols[i].map(function(m) { return HTM[m]; });
			var cube = cube0.clone().apply(cmv.join(' '));
			var coords = getCoords(cube);
			var slot = slotByColors(cube, slotColors);
			var res = solveXCross(coords, slot, 0, 1, 11, 1 | 2 | 4 | 16 | 32);
			if (res.opt == -1) {
				continue;
			}
			var pmv = res.sols[0].map(function(m) { return HTM[m]; });
			var total = cmv.length + pmv.length;
			if (!best || total < best.total) {
				best = {
					cross: cmv,
					pair: pmv,
					total: total
				};
			}
		}
		return best;
	}

	function slotByColors(cube, colors) {
		for (var s = 0; s < 4; s++) {
			var a = cube.centerColor(SLOTS[s].faces[0]);
			var b = cube.centerColor(SLOTS[s].faces[1]);
			if (colors.indexOf(a) != -1 && colors.indexOf(b) != -1) {
				return s;
			}
		}
		return -1;
	}

	return {
		FACES: FACES,
		NORMALS: NORMALS,
		COLOR_OF_FACE: COLOR_OF_FACE,
		COLOR_NAME: COLOR_NAME,
		SIDE_FACES: SIDE_FACES,
		SLOTS: SLOTS,
		ORIENTATIONS: ORIENTATIONS,
		Cube: Cube,
		parseMove: parseMove,
		parseAlg: parseAlg,
		rot: rot,
		inLayers: inLayers,
		normalFace: normalFace,
		posName: posName,
		heldCube: heldCube,
		holdRotation: holdRotation,
		getCoords: getCoords,
		solveCross: solveCross,
		solveXCross: solveXCross,
		analyze: analyze,
		bestPerSlot: bestPerSlot,
		crossThenPair: crossThenPair,
		slotByColors: slotByColors,
		algCost: algCost,
		relabel: relabel
	};
})();

if (typeof module !== 'undefined' && module.exports) {
	module.exports = xcsolver;
}
