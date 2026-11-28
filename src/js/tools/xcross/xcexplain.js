"use strict";

/**
 * X-Cross trainer: turns a solution into a scramble-specific walkthrough.
 *
 * It replays the solution on the sticker model, records what happens to the
 * six pieces that matter (4 white cross edges + the corner and edge of the
 * chosen pair) after every move, and writes the "what / why / how to turn it"
 * text from those events.
 */
var xcexplain = (function(xc) {

	var CN = xc.COLOR_NAME;
	var FACE_WORD = ['top', 'right', 'front', 'bottom', 'left', 'back'];
	var FACING_WORD = ['up', 'to the right', 'to the front', 'down', 'to the left', 'to the back'];

	function cap(s) {
		return s.charAt(0).toUpperCase() + s.substring(1);
	}

	function join(arr) {
		if (arr.length <= 1) {
			return arr.join('');
		}
		return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
	}

	function plural(n, word) {
		return n + ' ' + word + (n == 1 ? '' : 's');
	}

	/** "top-front" / "front-right" / "bottom-back-left" */
	function posWords(p) {
		var w = [];
		if (p[1] == 1) w.push('top');
		if (p[1] == -1) w.push('bottom');
		if (p[2] == 1) w.push('front');
		if (p[2] == -1) w.push('back');
		if (p[0] == 1) w.push('right');
		if (p[0] == -1) w.push('left');
		return w.join('-');
	}

	function posDesc(p) {
		return posWords(p) + ' (' + xc.posName(p) + ')';
	}

	function pieceName(colors) {
		var names = colors.split('').map(function(c) { return CN[c]; });
		return names.join('–') + (colors.length == 3 ? ' corner' : ' edge');
	}

	function eq(a, b) {
		return a[0] == b[0] && a[1] == b[1] && a[2] == b[2];
	}

	/** number of D turns (0..3) that carry bottom-layer position p to h, or -1 */
	function dOffset(p, h) {
		var q = p;
		for (var k = 0; k < 4; k++) {
			if (eq(q, h)) {
				return k;
			}
			q = xc.rot(q, 1, -1);
		}
		return -1;
	}

	/**
	 * snapshot of the tracked pieces of a held-frame cube.
	 * pair: [colorA, colorB] side colors of the chosen pair
	 */
	function snapshot(cube, pair) {
		var down = cube.centerColor(3);
		var faceOfColor = {};
		for (var f = 0; f < 6; f++) {
			faceOfColor[cube.centerColor(f)] = f;
		}
		var N = xc.NORMALS;
		var snap = {
			faceOfColor: faceOfColor,
			pieces: []
		};

		function addPiece(colors, kind) {
			var st = cube.findPiece(colors);
			var p = st[0].p;
			var home = [0, 0, 0];
			var facing = {};
			var isHome = true;
			for (var i = 0; i < st.length; i++) {
				var hf = faceOfColor[st[i].c];
				home = [home[0] + N[hf][0], home[1] + N[hf][1], home[2] + N[hf][2]];
				facing[st[i].c] = xc.normalFace(st[i].n);
				if (facing[st[i].c] != hf) {
					isHome = false;
				}
			}
			var piece = {
				colors: colors,
				kind: kind, // 'cross' | 'corner' | 'edge'
				name: pieceName(colors),
				p: p.slice(),
				home: home,
				facing: facing,
				isHome: isHome,
				placed: false, // in the bottom layer with white facing down
				off: -1 // D turns needed to bring a placed piece home
			};
			if (kind != 'edge') {
				piece.placed = p[1] == -1 && facing[down] == 3;
				if (piece.placed) {
					piece.off = dOffset(p, home);
				}
			}
			snap.pieces.push(piece);
			return piece;
		}
		for (var i = 0; i < 4; i++) {
			addPiece(down + cube.centerColor(xc.SIDE_FACES[i]), 'cross');
		}
		snap.corner = addPiece(down + pair[0] + pair[1], 'corner');
		snap.edge = addPiece(pair[0] + pair[1], 'edge');

		// is the pair connected (a 1x1x2 block with matching colours)?
		var c = snap.corner;
		var e = snap.edge;
		var diff = 0;
		for (var k = 0; k < 3; k++) {
			if (c.p[k] != e.p[k]) {
				diff++;
			}
		}
		snap.joined = diff == 1;
		if (snap.joined) {
			for (var col in e.facing) {
				if (c.facing[col] != e.facing[col]) {
					snap.joined = false;
				}
			}
		}

		// largest set of bottom pieces that agree with each other (same D offset)
		var cnt = [0, 0, 0, 0];
		for (var i = 0; i < 5; i++) {
			if (snap.pieces[i].placed) {
				cnt[snap.pieces[i].off]++;
			}
		}
		snap.bestOff = 0;
		for (var k = 1; k < 4; k++) {
			if (cnt[k] > cnt[snap.bestOff]) {
				snap.bestOff = k;
			}
		}
		snap.agree = cnt[snap.bestOff];
		snap.crossPlaced = 0;
		for (var i = 0; i < 4; i++) {
			if (snap.pieces[i].placed) {
				snap.crossPlaced++;
			}
		}
		snap.solved = cnt[0] == 5 && e.isHome;
		return snap;
	}

	// ---- finger tricks ----

	var FINGER = {
		'R': "Right wrist — turn the right side away from you (up).",
		"R'": "Right wrist — turn the right side back towards you (down).",
		'R2': "Right wrist, double turn. Go in the direction that leaves your thumb on the front for the next move.",
		'U': "Right index finger flicks the top layer (push the back-right corner to the left).",
		"U'": "Left index finger flicks the top layer (push the back-left corner to the right).",
		'U2': "Double flick: right index, then right middle finger (left hand if the right is busy).",
		'D': "Left ring finger pulls the bottom layer (hook the back-left and pull it towards the right).",
		"D'": "Right ring finger pulls the bottom layer (hook the back-right and pull it towards the left).",
		'D2': "Double pull on the bottom layer with two fingers of one hand (ring, then middle) — use the hand that is not turning next.",
		'F': "Right index finger pulls the top-right of the front face downward; let your right thumb slide under the cube first.",
		"F'": "Left index finger pulls the top-left of the front face downward (mirror of F). A right-thumb push up from the bottom-right also works.",
		'F2': "Right index then middle finger, double pull on the front face with the thumb under the cube.",
		'L': "Left wrist — turn the left side towards you (down).",
		"L'": "Left wrist — turn the left side away from you (up).",
		'L2': "Left wrist, double turn.",
		'B': "Awkward one: right index reaches over and pushes the top of the back face to the left (or left ring finger pushes its bottom to the right).",
		"B'": "Awkward one: left index reaches over and pushes the top of the back face to the right (or right ring finger pushes its bottom to the left).",
		'B2': "Awkward one: double push on the back face with index + middle finger. Expect a small regrip."
	};

	var OPP = { 'U': 'D', 'D': 'U', 'R': 'L', 'L': 'R', 'F': 'B', 'B': 'F' };

	function inverse(m) {
		return m.length == 1 ? m + "'" : m[1] == "'" ? m[0] : m;
	}

	function fingerTip(moves, i) {
		var tip = FINGER[moves[i]];
		var extra = [];
		if (i + 1 < moves.length && OPP[moves[i][0]] == moves[i + 1][0]) {
			extra.push(moves[i] + ' and ' + moves[i + 1] + ' are opposite faces: turn them at the same time, one with each hand.');
		}
		if (i > 0 && OPP[moves[i][0]] == moves[i - 1][0]) {
			extra.push('Done together with ' + moves[i - 1] + '.');
		}
		if (i + 1 < moves.length) {
			var a = moves[i];
			var b = moves[i + 1];
			if ((a == 'R' && b[0] == 'U') || (a == "L'" && b[0] == 'U')) {
				extra.push('Keep the wrist turned — the ' + b + ' flick follows immediately.');
			} else if (a[0] == 'F' && (b[0] == 'R' || b[0] == 'L')) {
				extra.push('Bring your thumbs back to the front as the turn finishes so the ' + b + ' wrist turn is ready.');
			}
		}
		return tip + (extra.length ? ' ' + extra.join(' ') : '');
	}

	// ---- per-move explanation ----

	function relWords(piece, snap) {
		// where a placed bottom piece sits relative to its home
		if (piece.off == 0) {
			return 'directly in its home';
		}
		var turn = ['', "one D turn (D) away from home", "a half turn (D2) away from home", "one D' turn away from home"][piece.off];
		return turn;
	}

	function centreWord(piece, snap) {
		// "under the green centre" for a bottom-layer edge
		var p = piece.p;
		for (var f = 0; f < 6; f++) {
			if (f == 0 || f == 3) {
				continue;
			}
			var n = xc.NORMALS[f];
			if (piece.kind == 'cross' && p[0] == n[0] && p[2] == n[2]) {
				for (var col in snap.faceOfColor) {
					if (snap.faceOfColor[col] == f) {
						return 'under the ' + CN[col] + ' centre';
					}
				}
			}
		}
		return 'at ' + posDesc(p);
	}

	function movedPieces(a, b) {
		var ret = [];
		for (var i = 0; i < 6; i++) {
			var x = a.pieces[i];
			var y = b.pieces[i];
			var same = eq(x.p, y.p);
			for (var col in x.facing) {
				if (x.facing[col] != y.facing[col]) {
					same = false;
				}
			}
			if (!same) {
				ret.push(i);
			}
		}
		return ret;
	}

	/**
	 * events of one move: what became right, what was (temporarily) disturbed
	 */
	function diffEvents(a, b) {
		var ev = {
			placed: [], // indices of bottom pieces that land on the bottom, white down
			lifted: [], // indices that leave it
			joined: !a.joined && b.joined,
			split: a.joined && !b.joined,
			edgeHome: !a.edge.isHome && b.edge.isHome,
			edgeLeft: a.edge.isHome && !b.edge.isHome,
			agreeUp: b.agree > a.agree,
			agreeDown: b.agree < a.agree,
			solved: b.solved,
			moved: movedPieces(a, b)
		};
		for (var i = 0; i < 5; i++) {
			if (!a.pieces[i].placed && b.pieces[i].placed) {
				ev.placed.push(i);
			} else if (a.pieces[i].placed && !b.pieces[i].placed) {
				// a corner that merely happens to lie white-down in the scramble is not "built"
				if (a.pieces[i].kind == 'cross' || a.pieces[i].built) {
					ev.lifted.push(i);
				}
			}
		}
		ev.good = ev.placed.length > 0 || ev.joined || ev.edgeHome || ev.solved;
		return ev;
	}

	function goalPhrase(ev, b) {
		// short phrase for what a move achieves, used when referring to it from another move
		var g = [];
		if (ev.solved) {
			return 'finishes the X-cross';
		}
		var pairIn = ev.placed.indexOf(4) != -1 && b.edge.isHome;
		for (var i = 0; i < ev.placed.length; i++) {
			if (ev.placed[i] == 4 && pairIn) {
				continue;
			}
			g.push('puts the ' + b.pieces[ev.placed[i]].name + ' on the bottom');
		}
		if (pairIn) {
			g.push('slots the pair in');
		} else {
			if (ev.joined) {
				g.push('connects the pair');
			}
			if (ev.edgeHome) {
				g.push('drops the ' + b.edge.name + ' into its slot');
			}
		}
		return join(g);
	}

	function explainMove(tut, i) {
		var moves = tut.moves;
		var a = tut.states[i];
		var b = tut.states[i + 1];
		var ev = tut.events[i];
		var mv = moves[i];
		var face = mv[0];
		var out = [];
		var isD = face == 'D';

		// what moved
		var movedNames = ev.moved.map(function(k) { return b.pieces[k].name; });

		if (isD) {
			var riders = [];
			for (var k = 0; k < 5; k++) {
				if (a.pieces[k].placed) {
					riders.push(a.pieces[k].name);
				}
			}
			if (riders.length == 1) {
				out.push(mv + ' only turns the bottom layer. The ' + riders[0] + ' rides along, still white-down, so nothing you built is lost.');
			} else if (riders.length) {
				out.push(mv + ' only turns the bottom layer. The ' + join(riders) + ' ride along together and keep their order, so nothing you built is lost.');
			} else {
				out.push(mv + ' only turns the bottom layer.');
			}
		}

		if (ev.solved) {
			var last = [];
			for (var k = 0; k < ev.placed.length; k++) {
				last.push('the ' + b.pieces[ev.placed[k]].name);
			}
			if (ev.edgeHome) {
				last.push('the ' + b.edge.name);
			}
			if (isD) {
				out.push('This last turn lines every bottom piece up with its centre.');
			} else if (last.length) {
				out.push('The final move drops ' + join(last) + ' into place.');
			}
			out.push('The white cross and the ' + tut.pairName + ' pair are solved: X-cross done.');
			return out.join(' ');
		}

		// positives
		if (ev.placed.length >= 2) {
			var names = ev.placed.map(function(k) { return 'the ' + b.pieces[k].name; });
			var offs = ev.placed.map(function(k) { return b.pieces[k].off; });
			var same = offs.every(function(o) { return o == offs[0]; });
			out.push('One turn, ' + (ev.placed.length == 2 ? 'two' : 'several') + ' pieces: ' + join(names) + ' reach the bottom together, white facing down' +
				(same ? ' \u2014 ' + relWords(b.pieces[ev.placed[0]], b).replace('its home', 'their homes') + '.' : '.'));
		} else if (ev.placed.length == 1) {
			var pc = b.pieces[ev.placed[0]];
			var others = [];
			for (var j = 0; j < 5; j++) {
				if (j != ev.placed[0] && b.pieces[j].placed && b.pieces[j].off == pc.off) {
					others.push(b.pieces[j].name);
				}
			}
			var s;
			if (pc.kind == 'cross') {
				s = 'Brings the ' + pc.name + ' down to the bottom with white facing down, ' + centreWord(pc, b) + ' \u2014 ' + relWords(pc, b) + '.';
			} else {
				s = 'Places the ' + pc.name + ' in the bottom layer at ' + posDesc(pc.p) + ' with white facing down \u2014 ' + relWords(pc, b) + '.';
			}
			if (others.length) {
				s += ' It is correct relative to the ' + join(others) + (pc.off == 0 ? '.' : ', which is all that matters until the final D adjustment.');
			} else if (pc.off != 0 && b.crossPlaced + (b.corner.placed ? 1 : 0) == 1) {
				s += ' With nothing else on the bottom yet, any spot is fine: bottom pieces only need to be right relative to each other.';
			}
			out.push(s);
		}
		if (ev.joined) {
			out.push('This connects the ' + b.corner.name + ' and the ' + b.edge.name + ': they now sit together at ' + posWords(b.corner.p) + ' / ' + posWords(b.edge.p) + ' with matching colours. From here on they move as one block.');
		}
		if (ev.edgeHome) {
			out.push('The ' + b.edge.name + ' lands in its slot between the ' + CN[tut.pair[0]] + ' and ' + CN[tut.pair[1]] + ' centres.');
		}

		// pieces that are carried without being finished
		if (!ev.good) {
			var nxtEv = nextGood(tut, i);
			var key = {};
			if (nxtEv != -1) {
				var ne = tut.events[nxtEv];
				for (var k = 0; k < ne.placed.length; k++) {
					key[ne.placed[k]] = true;
				}
				if (ne.joined || ne.edgeHome || ne.solved) {
					key[4] = key[5] = true;
				}
				if (ne.solved) {
					for (var k = 0; k < ne.moved.length; k++) {
						key[ne.moved[k]] = true;
					}
				}
			}
			var carried = [];
			var also = [];
			// the face of the next turn that is not on this face: pieces moved onto / off it explain most setups
			var nf = -1;
			var nmv = '';
			for (var j = i + 1; j < moves.length && j <= i + 2; j++) {
				if (moves[j][0] != face && moves[j][0] != OPP[face]) {
					nf = xc.FACES.indexOf(moves[j][0]);
					nmv = moves[j];
					break;
				}
			}
			var onFace = function(p, f) {
				var n = xc.NORMALS[f];
				return p[0] * n[0] + p[1] * n[1] + p[2] * n[2] == 1;
			};
			for (var k = 0; k < ev.moved.length; k++) {
				var idx = ev.moved[k];
				if (isD && a.pieces[idx].placed) {
					continue;
				}
				var name = 'the ' + b.pieces[idx].name;
				var path = posWords(a.pieces[idx].p) + ' \u2192 ' + posWords(b.pieces[idx].p);
				var was = nf != -1 && onFace(a.pieces[idx].p, nf);
				var is = nf != -1 && onFace(b.pieces[idx].p, nf);
				if (!was && is) {
					carried.push('puts ' + name + ' onto the ' + FACE_WORD[nf] + ' face (' + path + ') so that ' + nmv + ' can carry it');
				} else if (was && !is) {
					carried.push('moves ' + name + ' off the ' + FACE_WORD[nf] + ' face (' + path + ') so that ' + nmv + ' leaves it alone');
				} else if (key[idx] || ev.moved.length <= 2) {
					var pay = pieceGood(tut, i, idx);
					carried.push('takes ' + name + ' ' + path + (pay != -1 && pay != nxtEv ? ' (' + moves[pay] + ', move ' + (pay + 1) + ', finishes it)' : ''));
				} else {
					also.push(name);
				}
			}
			if (!carried.length && also.length) {
				carried = ['moves ' + join(also)];
				also = [];
			}
			var nxt = nextGood(tut, i);
			var payoff = nxt == -1 ? '' : moves[nxt] + ' (move ' + (nxt + 1) + '), which ' + goalPhrase(tut.events[nxt], tut.states[nxt + 1]);
			if (isD) {
				if (payoff) {
					out.push('It rotates the bottom so the right gap is waiting for ' + payoff + '.');
				}
			} else if (carried.length) {
				out.push('Setup move: it ' + join(carried) + '.' + (also.length ? ' ' + cap(join(also)) + (also.length == 1 ? ' comes' : ' come') + ' along for the ride.' : '') +
					(payoff ? ' Nothing is solved yet — this prepares ' + payoff + '.' : ''));
			} else {
				out.push('Setup move: none of the six tracked pieces is on the ' + FACE_WORD[xc.FACES.indexOf(face)] + ' face right now, so this turn is about what it uncovers.' + (payoff ? ' It prepares ' + payoff + '.' : ''));
			}
			if (a.joined && b.joined && ev.moved.indexOf(4) != -1 && ev.moved.indexOf(5) != -1) {
				out.push('The pair travels as a block and stays connected.');
			}
		} else if (a.joined && b.joined && ev.moved.indexOf(4) != -1 && ev.moved.indexOf(5) != -1 && !b.corner.placed) {
			out.push('The connected pair is carried along as a block.');
		}

		// negatives
		if (ev.split) {
			var re = -1;
			for (var j = i + 1; j < moves.length; j++) {
				if (tut.events[j].joined) {
					re = j;
					break;
				}
			}
			out.push('The corner and edge are separated for a moment' + (re != -1 ? '; ' + moves[re] + ' (move ' + (re + 1) + ') brings them back together.' : '.'));
		}
		for (var k = 0; k < ev.lifted.length; k++) {
			var idx = ev.lifted[k];
			var back = -1;
			for (var j = i + 1; j < moves.length; j++) {
				if (tut.events[j].placed.indexOf(idx) != -1) {
					back = j;
					break;
				}
			}
			out.push('It lifts the ' + a.pieces[idx].name + ' out of the bottom for now' + (back != -1 ? ' — ' + moves[back] + ' (move ' + (back + 1) + ') puts it back.' : '.'));
		}
		if (ev.edgeLeft) {
			out.push('The ' + a.edge.name + ' leaves its slot temporarily.');
		}

		// conjugate: this move undoes an earlier one
		for (var j = i - 1; j >= 0 && j >= i - 4; j--) {
			if (moves[j] == inverse(mv) && moves[j][0] != 'D') {
				var clean = true;
				for (var q = j + 1; q < i; q++) {
					if (moves[q][0] == face || moves[q][0] == 'D') {
						clean = false;
					}
				}
				if (clean && i - j >= 2 && i - j <= 3) {
					out.push('Notice the shape ' + moves.slice(j, i + 1).join(' ') + ': ' + moves[j] + ' opens things up, the middle does the work, and ' + mv + ' closes it again. That "open – work – close" pattern is how pieces are inserted without wrecking the cross.');
				}
				break;
			}
		}

		// what is deliberately left alone
		if (!isD && a.joined && ev.moved.indexOf(4) == -1 && ev.moved.indexOf(5) == -1 && i > 0) {
			out.push('The connected pair is not on the ' + FACE_WORD[xc.FACES.indexOf(face)] + ' face, so it stays safe.');
		}
		return out.join(' ');
	}

	/** the next move after i that places / connects / homes tracked piece idx */
	function pieceGood(tut, i, idx) {
		for (var j = i + 1; j < tut.moves.length; j++) {
			var ev = tut.events[j];
			if (ev.moved.indexOf(idx) == -1) {
				continue;
			}
			if (ev.placed.indexOf(idx) != -1 || (idx == 5 && ev.edgeHome) || ((idx == 4 || idx == 5) && ev.joined)) {
				return j;
			}
			if (ev.solved && tut.moves[j][0] != 'D') {
				return j;
			}
		}
		return -1;
	}

	function nextGood(tut, i) {
		for (var j = i + 1; j < tut.moves.length; j++) {
			if (tut.events[j].good) {
				return j;
			}
		}
		return -1;
	}

	// ---- whole tutorial ----

	function replay(scramble, cand) {
		var cube = xc.heldCube(scramble, cand.ori);
		var states = [snapshot(cube, cand.pair)];
		for (var i = 0; i < cand.moves.length; i++) {
			cube.move(cand.moves[i]);
			states.push(snapshot(cube, cand.pair));
		}
		var events = [];
		for (var i = 0; i < cand.moves.length; i++) {
			var ev = diffEvents(states[i], states[i + 1]);
			events.push(ev);
			// remember which bottom pieces this solution put there itself
			for (var k = 0; k < 5; k++) {
				var was = states[i].pieces[k].built && states[i + 1].pieces[k].placed;
				states[i + 1].pieces[k].built = was || ev.placed.indexOf(k) != -1;
			}
		}
		return {
			states: states,
			events: events
		};
	}

	/**
	 * how easy is a solution to follow? lower is better. Solutions that build
	 * things up step by step beat ones that juggle pieces in and out.
	 */
	function readability(rep) {
		var pen = 0;
		var n = rep.events.length;
		for (var i = 0; i < n; i++) {
			var ev = rep.events[i];
			pen += 0.35 * ev.lifted.length;
			if (ev.split) {
				pen += 0.5;
			}
			if (ev.edgeLeft) {
				pen += 0.25;
			}
		}
		// a pair that is built before the end is something a human can plan
		var t = joinedSince(rep.states);
		if (t >= n) {
			pen += 0.3;
		}
		return pen;
	}

	/** first index from which the pair stays connected until the end */
	function joinedSince(states) {
		var t = states.length - 1;
		while (t > 0 && states[t - 1].joined) {
			t--;
		}
		return t;
	}

	/** the corner is turned in under an already slotted edge by a D move ("pseudo-slotting") */
	function isPseudoSlot(tut) {
		var t = joinedSince(tut.states);
		return t > 0 && tut.moves[t - 1][0] == 'D' && tut.states[t].edge.isHome && tut.states[t - 1].edge.isHome;
	}

	/** re-rank the cheapest candidates by fingertrick cost + readability */
	function pickBest(scramble, analysis, limit) {
		var list = analysis.cands.slice(0, limit || 80);
		var scored = [];
		for (var i = 0; i < list.length; i++) {
			var rep = replay(scramble, list[i]);
			scored.push([list[i].cost + 0.5 * list[i].len + 0.6 * readability(rep), i, list[i]]);
		}
		scored.sort(function(a, b) {
			return a[0] - b[0] || a[1] - b[1];
		});
		return scored.map(function(s) { return s[2]; });
	}

	function build(scramble, cand, analysis) {
		var rep = replay(scramble, cand);
		var states = rep.states;
		var ori = {
			front: xc.ORIENTATIONS[cand.ori].front,
			rot: xc.holdRotation(new xc.Cube().apply(scramble), cand.ori)
		};
		var start = states[0];
		var tut = {
			scramble: scramble,
			cand: cand,
			ori: ori,
			moves: cand.moves,
			pair: cand.pair,
			pairName: CN[cand.pair[0]] + '–' + CN[cand.pair[1]],
			states: states,
			events: rep.events,
			steps: [],
			phases: []
		};

		// where the pair is going, in the held frame
		var slotP = start.edge.home;
		tut.slotWords = posWords(slotP);
		tut.slotName = xc.posName(slotP);

		// focus pieces (for highlighting): colour sets
		tut.focus = start.pieces.map(function(p) { return p.colors; });

		// hold instruction
		tut.hold = 'Scramble with white on top and green in front. Then turn the whole cube (' + ori.rot + ') so that white is on the bottom and ' + CN[ori.front] + ' faces you. All moves below are from that grip.';

		for (var i = 0; i < cand.moves.length; i++) {
			tut.steps.push({
				move: cand.moves[i],
				text: explainMove(tut, i),
				finger: fingerTip(cand.moves, i),
				good: rep.events[i].good
			});
		}

		// phases: runs of moves that end with something being achieved
		var from = 0;
		for (var i = 0; i < cand.moves.length; i++) {
			var last = i == cand.moves.length - 1;
			if (rep.events[i].good || last) {
				// swallow a following pure D adjustment into the next phase, not this one
				tut.phases.push({
					from: from,
					to: i,
					moves: cand.moves.slice(from, i + 1),
					goal: cap(goalPhrase(rep.events[i], states[i + 1]) || 'adjust')
				});
				from = i + 1;
			}
		}
		for (var i = 0; i < tut.phases.length; i++) {
			for (var j = tut.phases[i].from; j <= tut.phases[i].to; j++) {
				tut.steps[j].phase = i;
			}
		}

		tut.baseline = xc.crossThenPair(scramble, cand.ori, cand.pair);
		tut.hints = buildHints(tut, analysis);
		tut.summary = buildSummary(tut, analysis);
		tut.principles = buildPrinciples(tut, analysis);
		return tut;
	}

	function whereNow(piece, down) {
		var s = 'at ' + posDesc(piece.p);
		if (piece.kind == 'edge') {
			var cols = piece.colors.split('');
			s += ', ' + CN[cols[0]] + ' facing ' + FACING_WORD[piece.facing[cols[0]]];
		} else {
			s += ', white facing ' + FACING_WORD[piece.facing[down]];
		}
		return s;
	}

	/** progressive hints: which pieces, where they go, how they come together. No moves. */
	function buildHints(tut, analysis) {
		var s0 = tut.states[0];
		var n = tut.moves.length;
		var hints = [];

		// 1: the pieces
		var h1 = 'Hold white on the bottom, ' + CN[tut.ori.front] + ' in front (' + tut.ori.rot + ' from the scramble position). ' +
			'Besides the four white cross edges, watch one pair: the ' + s0.corner.name + ' and the ' + s0.edge.name + '.';
		hints.push({
			title: 'Which pieces',
			text: h1
		});

		// 2: where they are now and where they go
		var placed = [];
		for (var i = 0; i < 4; i++) {
			if (s0.pieces[i].placed) {
				placed.push(s0.pieces[i].name);
			}
		}
		var h2 = 'The corner is ' + whereNow(s0.corner, 'W') + '. The edge is ' + whereNow(s0.edge, 'W') + '. ' +
			'They belong in the ' + tut.slotWords + ' slot, between the ' + CN[tut.pair[0]] + ' and ' + CN[tut.pair[1]] + ' centres. ';
		if (s0.joined) {
			h2 += 'They are already connected — a free pair.';
		} else {
			h2 += 'They are not connected yet.';
		}
		if (placed.length) {
			h2 += ' Already on the bottom with white down: the ' + join(placed) + '.';
		}
		hints.push({
			title: 'Where they are',
			text: h2
		});

		// 3: the shape of the solution
		var t = joinedSince(tut.states);
		var order = [];
		var seen = {};
		for (var i = 0; i < n; i++) {
			var ev = tut.events[i];
			for (var k = 0; k < ev.placed.length; k++) {
				var idx = ev.placed[k];
				// only count the last time each piece is placed
				seen[idx] = i;
			}
		}
		var lastPlaced = [];
		for (var idx in seen) {
			lastPlaced.push([seen[idx], +idx]);
		}
		lastPlaced.sort(function(a, b) { return a[0] - b[0]; });
		for (var i = 0; i < lastPlaced.length; i++) {
			if (lastPlaced[i][1] < 4) {
				order.push(CN[tut.states[0].pieces[lastPlaced[i][1]].colors[1]]);
			}
		}
		var h3 = 'An X-cross exists in ' + plural(n, 'move') + ' (the cross alone takes ' + analysis.crossOpt + '). ';
		if (t == 0) {
			h3 += 'The pair stays connected the whole time: plan a cross that never turns a face the pair is on, or that carries it as a block.';
		} else if (isPseudoSlot(tut)) {
			h3 += 'The pair is not built in the top layer: the edge goes into its slot on its own, the corner is placed on the bottom next to the cross edges, and a D turn (move ' + t + ' of ' + n + ') swings the corner in under the edge.';
		} else if (t < n) {
			h3 += 'The pair gets connected at move ' + t + ' of ' + n + ', then goes in together with the remaining cross edge' + (n - t > 2 ? 's' : '') + '.';
		} else {
			h3 += 'The corner and edge are never paired up in the top layer — each is steered to the slot separately and they only meet there on the last moves.';
		}
		if (order.length > 1) {
			h3 += ' Cross edges settle in this order: ' + order.join(' → ') + '.';
		}
		hints.push({
			title: 'The idea',
			text: h3
		});

		// 4: first move only
		hints.push({
			title: 'First move',
			text: 'Start with ' + tut.moves[0] + '. ' + tut.steps[0].text
		});
		return hints;
	}

	function buildSummary(tut, analysis) {
		var n = tut.moves.length;
		var s0 = tut.states[0];
		var lines = [];
		var t = joinedSince(tut.states);
		var kind;
		if (t == 0) {
			kind = 'Free pair. The ' + s0.corner.name + ' and ' + s0.edge.name + ' are already connected in this scramble, so the whole job is to build the cross around them without tearing them apart.';
		} else if (isPseudoSlot(tut)) {
			kind = 'Edge first, corner underneath. The ' + s0.edge.name + ' is dropped into its slot while the bottom layer is still turned off-centre. The ' + s0.corner.name + ' is placed on the bottom next to the cross edges, and the D turn at move ' + t + ' swings it in under the edge.';
		} else if (t < n) {
			kind = 'Pair on the way. While the cross edges are being placed, the ' + s0.corner.name + ' and ' + s0.edge.name + ' are brought together (after move ' + t + '), and the finished pair is then inserted with the last part of the cross.';
		} else {
			kind = 'Separate delivery. The ' + s0.corner.name + ' and ' + s0.edge.name + ' are never paired in the top layer. Each one is steered to the ' + tut.slotWords + ' slot by the same turns that place the cross edges, and they only meet on the final moves.';
		}
		lines.push(kind);
		var base = tut.baseline;
		if (base) {
			lines.push('Move count: this X-cross is ' + plural(n, 'move') + '. Solving the cross first (' + base.cross.length + ') and then inserting the same pair (' + base.pair.length + ') would take ' + base.total + ' — the X-cross saves ' + plural(base.total - n, 'move') + ' and a whole look-ahead pause.');
		}
		return lines;
	}

	function buildPrinciples(tut, analysis) {
		var n = tut.moves.length;
		var s0 = tut.states[0];
		var t = joinedSince(tut.states);
		var moves = tut.moves;
		var dCount = 0;
		var bCount = 0;
		var lifted = 0;
		for (var i = 0; i < n; i++) {
			if (moves[i][0] == 'D') dCount++;
			if (moves[i][0] == 'B') bCount++;
			lifted += tut.events[i].lifted.length;
		}
		var offPlaced = false;
		for (var i = 1; i < n; i++) {
			for (var k = 0; k < 5; k++) {
				if (tut.states[i].pieces[k].placed && tut.states[i].pieces[k].off != 0) {
					offPlaced = true;
				}
			}
		}
		var list = [];
		list.push({
			title: '1. Plan the whole cross before you plan the pair',
			body: 'An X-cross is a normal cross with two extra pieces tracked through it. If you cannot see the full cross in inspection (5–7 moves, never more than 8), you have nothing to attach the pair to.',
			here: 'This scramble: the cross on its own is ' + plural(analysis.crossOpt, 'move') + '; the X-cross is ' + n + '.'
		});
		list.push({
			title: '2. Choose the pair, do not hunt for it',
			body: 'Look at the four white corners and their matching edges. Take a pair that is already connected, or whose two pieces sit in the top layer away from your cross moves, or that needs one turn to connect. Skip pairs whose pieces are buried under cross edges.',
			here: 'This scramble: shortest possible X-cross per pair \u2014 ' + analysis.slotOpt.map(function(o, k) {
				return CN[analysis.slotPairs[k][0]] + '\u2013' + CN[analysis.slotPairs[k][1]] + ' ' + o;
			}).join(', ') + '. The ' + tut.pairName + ' pair was picked for the best mix of move count and comfortable turns.' + (s0.joined ? ' Its pieces start connected.' : '')
		});
		list.push({
			title: '3. Track, do not recompute',
			body: 'For every cross move ask one question: is the corner or the edge on the face I am turning? If not, it stays where it is. If so, follow it a quarter turn. That is all the look-ahead an X-cross needs.',
			here: 'This scramble: the corner is touched by ' + countMoves(tut, 4) + ' of the ' + n + ' moves and the edge by ' + countMoves(tut, 5) + '.'
		});
		list.push({
			title: '4. Bottom pieces only need to be right relative to each other',
			body: 'Until the last D turn, the bottom layer is a turntable. Drop each cross edge next to the correct neighbour instead of under its own centre, and fix everything with one D move at the end (or absorb it into another move). This freedom is what lets you choose cross moves that also help the pair.',
			here: 'This scramble: ' + (dCount ? plural(dCount, 'D move') + ' adjust' + (dCount == 1 ? 's' : '') + ' the turntable' : 'no D adjustment is needed') + (offPlaced ? ', and pieces are placed off-centre on purpose along the way.' : '.')
		});
		list.push({
			title: '5. Keep the slot open and fill it last',
			body: 'The pair needs a way in. Leave the cross edge that borders the slot for late in the solution, so the turn that places it can carry the pair in as well. A slot that is closed early forces an extra "open – insert – close".',
			here: 'This scramble: the pair goes into the ' + tut.slotWords + ' slot' + (t < n && t > 0 ? ', connected from move ' + t + ' on.' : t == 0 ? ', connected from the start.' : ', with corner and edge arriving separately.')
		});
		list.push({
			title: '6. Protect what you have built',
			body: 'Once two pieces are connected, only turn faces that contain both of them or neither. Turning a face that holds just one of them splits the pair. The same goes for placed cross edges: a face turn that lifts one out must be paired with a turn that puts it back.',
			here: 'This scramble: ' + (lifted ? plural(lifted, 'placed piece') + ' ' + (lifted == 1 ? 'is' : 'are') + ' lifted out and restored along the way.' : 'nothing that is placed ever has to be taken out again.')
		});
		list.push({
			title: '7. Turn it so your hands like it',
			body: 'You are free to rotate the cube during inspection. Pick the front colour that makes the solution mostly R, U, F, D and L turns, do opposite faces at the same time, and avoid B moves. Finish with your thumbs on the front and your eyes already on the top layer looking for the second pair.',
			here: 'This scramble: with ' + CN[tut.ori.front] + ' in front the solution has ' + (bCount ? plural(bCount, 'B move') : 'no B moves') + '.'
		});
		list.push({
			title: '8. Know when not to',
			body: 'If you cannot see an X-cross of about 10 moves or fewer in 15 seconds, do a clean cross and use the spare inspection time to find your first pair instead. A smooth cross-to-pair transition beats a hesitant X-cross.',
			here: ''
		});
		return list;
	}

	function countMoves(tut, idx) {
		var c = 0;
		for (var i = 0; i < tut.events.length; i++) {
			if (tut.events[i].moved.indexOf(idx) != -1) {
				c++;
			}
		}
		return c;
	}

	return {
		build: build,
		pickBest: pickBest,
		snapshot: snapshot,
		replay: replay,
		posWords: posWords,
		pieceName: pieceName
	};
})(typeof xcsolver !== 'undefined' ? xcsolver : require('./xcsolver.js'));

if (typeof module !== 'undefined' && module.exports) {
	module.exports = xcexplain;
}
