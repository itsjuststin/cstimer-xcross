"use strict";

/**
 * X-Cross trainer: which hand and finger turns each move, and where a regrip
 * is unavoidable.
 *
 * Each hand is in one of three grips, named by where its thumb sits:
 *   'h' home   - thumb on the front face, fingers behind the cube
 *   't' top    - thumb on the top face (after turning that side up/away)
 *   'b' bottom - thumb on the bottom face (after turning that side towards you)
 * Wrist turns (R, L families) carry the hand from one grip to the next; flicks
 * leave it where it is. A move that cannot be reached from the current grip
 * costs a regrip. The cheapest sequence of executions is found by dynamic
 * programming over the nine (left, right) grip states.
 */
var xcfingers = (function() {

	var GRIPS = ['h', 't', 'b'];
	var GRIP_WORD = { 'h': 'on the front', 't': 'on top', 'b': 'underneath' };
	var HAND_WORD = { 'L': 'left', 'R': 'right' };
	var REGRIP_COST = 1;

	/**
	 * ways to execute each move.
	 * hand, fingers, need: grips of that hand it works from, next: grip afterwards
	 * (wrist turns only), cost: awkwardness, at: contact point on the cube
	 * (x right, y up, z towards the solver; the cube spans -1.5..1.5) and dir: the
	 * way the finger moves there. text is keyed by grip when it differs.
	 */
	function wrist(hand, need, next, text, at, dir) {
		return { hand: hand, fingers: ['wrist'], need: need, next: next, cost: 0, text: text, at: at, dir: dir };
	}

	function flick(hand, fingers, need, cost, text, at, dir) {
		return { hand: hand, fingers: fingers, need: need, next: null, cost: cost, text: text, at: at, dir: dir };
	}

	var EXEC = {
		'R': [wrist('R', ['h', 'b'], { 'h': 't', 'b': 'h' }, 'Right wrist: roll the right side up and away from you.', [1, 0, 1.5], [0, 1, 0])],
		"R'": [wrist('R', ['h', 't'], { 'h': 'b', 't': 'h' }, 'Right wrist: roll the right side down towards you.', [1, 0, 1.5], [0, -1, 0])],
		'R2': [
			wrist('R', ['b'], { 'b': 't' }, 'Right wrist: half turn up and away, from thumb-underneath to thumb-on-top.', [1, 0, 1.5], [0, 1, 0]),
			wrist('R', ['t'], { 't': 'b' }, 'Right wrist: half turn down towards you, from thumb-on-top to thumb-underneath.', [1, 0, 1.5], [0, -1, 0])
		],
		"L'": [wrist('L', ['h', 'b'], { 'h': 't', 'b': 'h' }, 'Left wrist: roll the left side up and away from you.', [-1, 0, 1.5], [0, 1, 0])],
		'L': [wrist('L', ['h', 't'], { 'h': 'b', 't': 'h' }, 'Left wrist: roll the left side down towards you.', [-1, 0, 1.5], [0, -1, 0])],
		'L2': [
			wrist('L', ['b'], { 'b': 't' }, 'Left wrist: half turn up and away, from thumb-underneath to thumb-on-top.', [-1, 0, 1.5], [0, 1, 0]),
			wrist('L', ['t'], { 't': 'b' }, 'Left wrist: half turn down towards you, from thumb-on-top to thumb-underneath.', [-1, 0, 1.5], [0, -1, 0])
		],
		'U': [
			flick('R', ['index'], ['h', 't'], 0, 'Right index finger: hook the back of the top layer and pull it to the right.', [1, 1, -1.5], [1, 0, 0]),
			flick('R', ['index'], ['b'], 0.3, 'Right index finger: it is already on top, so push the front of the top layer to the left.', [1, 1, 1.5], [-1, 0, 0]),
			flick('L', ['index'], ['b'], 0.5, 'Left index finger: push the front of the top layer away to the left.', [-0.4, 1, 1.5], [-1, 0, 0])
		],
		"U'": [
			flick('L', ['index'], ['h', 't'], 0, 'Left index finger: hook the back of the top layer and pull it to the left.', [-1, 1, -1.5], [-1, 0, 0]),
			flick('L', ['index'], ['b'], 0.3, 'Left index finger: it is already on top, so push the front of the top layer to the right.', [-1, 1, 1.5], [1, 0, 0]),
			flick('R', ['index'], ['b'], 0.5, 'Right index finger: push the front of the top layer away to the right.', [0.4, 1, 1.5], [1, 0, 0])
		],
		'U2': [
			flick('R', ['index', 'middle'], ['h', 't'], 0.15, 'Right index then middle finger: double pull on the back of the top layer, to the right.', [1, 1, -1.5], [1, 0, 0]),
			flick('L', ['index', 'middle'], ['h', 't'], 0.2, 'Left index then middle finger: double pull on the back of the top layer, to the left.', [-1, 1, -1.5], [-1, 0, 0])
		],
		'D': [
			flick('L', ['ring'], ['h', 't'], 0, 'Left ring finger: hook the back of the bottom layer and pull it to the left.', [-1, -1, -1.5], [-1, 0, 0]),
			flick('R', ['ring'], ['h'], 0.5, 'Right ring finger: push the back of the bottom layer away to the left.', [0.4, -1, -1.5], [-1, 0, 0])
		],
		"D'": [
			flick('R', ['ring'], ['h', 't'], 0, 'Right ring finger: hook the back of the bottom layer and pull it to the right.', [1, -1, -1.5], [1, 0, 0]),
			flick('L', ['ring'], ['h'], 0.5, 'Left ring finger: push the back of the bottom layer away to the right.', [-0.4, -1, -1.5], [1, 0, 0])
		],
		'D2': [
			flick('L', ['ring', 'middle'], ['h', 't'], 0.2, 'Left ring then middle finger: double pull on the back of the bottom layer, to the left.', [-1, -1, -1.5], [-1, 0, 0]),
			flick('R', ['ring', 'middle'], ['h', 't'], 0.2, 'Right ring then middle finger: double pull on the back of the bottom layer, to the right.', [1, -1, -1.5], [1, 0, 0])
		],
		'F': [
			flick('R', ['index'], ['b'], 0, 'Right index finger: reach over the top-right of the front face and pull it down. Your thumb is underneath, out of the way.', [1, 1.5, 1], [1, 0, 0]),
			flick('L', ['thumb'], ['h'], 0.3, 'Left thumb: it is on the front face already, so push the left side of the front face up.', [-1, -1, 1.5], [0, 1, 0])
		],
		"F'": [
			flick('L', ['index'], ['b'], 0, 'Left index finger: reach over the top-left of the front face and pull it down. Your thumb is underneath, out of the way.', [-1, 1.5, 1], [-1, 0, 0]),
			flick('R', ['thumb'], ['h'], 0.3, 'Right thumb: it is on the front face already, so push the right side of the front face up.', [1, -1, 1.5], [0, 1, 0])
		],
		'F2': [
			flick('R', ['index', 'middle'], ['b'], 0.2, 'Right index then middle finger: double pull on the top of the front face, thumb underneath.', [1, 1.5, 1], [1, 0, 0]),
			flick('L', ['index', 'middle'], ['b'], 0.25, 'Left index then middle finger: double pull on the top of the front face, thumb underneath.', [-1, 1.5, 1], [-1, 0, 0])
		],
		'B': [
			flick('L', ['index'], ['h', 't'], 0.6, 'Left index finger: reach to the back face (not the top layer) and pull its top edge to the left. Awkward; go slowly.', [-1, 1.5, -1], [-1, 0, 0])
		],
		"B'": [
			flick('R', ['index'], ['h', 't'], 0.6, 'Right index finger: reach to the back face (not the top layer) and pull its top edge to the right. Awkward; go slowly.', [1, 1.5, -1], [1, 0, 0])
		],
		'B2': [
			flick('R', ['index', 'middle'], ['h', 't'], 0.9, 'Right index then middle finger: double pull on the top edge of the back face, to the right.', [1, 1.5, -1], [1, 0, 0]),
			flick('L', ['index', 'middle'], ['h', 't'], 0.9, 'Left index then middle finger: double pull on the top edge of the back face, to the left.', [-1, 1.5, -1], [-1, 0, 0])
		]
	};

	function regripText(hand, from, to) {
		return 'Regrip your ' + HAND_WORD[hand] + ' hand: move the thumb from ' + GRIP_WORD[from].replace('underneath', 'the bottom').replace('on top', 'the top').replace('on the front', 'the front') +
			' to ' + GRIP_WORD[to].replace('underneath', 'the bottom').replace('on top', 'the top').replace('on the front', 'the front') + '.';
	}

	/**
	 * plan(moves) -> {
	 *   start: {L, R}            grips to take before the first move
	 *   steps: [{move, hand, fingers, text, at, dir, regrips: [{hand, from, to, text}], grip: {L, R}, after: {L, R}}]
	 *   regrips: total number of regrips, cost: regrips + awkwardness
	 * }
	 */
	function plan(moves) {
		var n = moves.length;
		// best[i][state] = {cost, prev state, exec, regrips}
		var best = [];
		var first = {};
		for (var a = 0; a < 3; a++) {
			for (var b = 0; b < 3; b++) {
				// the first grip is free (taken during inspection), but home is the natural one
				first[GRIPS[a] + GRIPS[b]] = {
					cost: (a ? 0.2 : 0) + (b ? 0.2 : 0)
				};
			}
		}
		best.push(first);
		for (var i = 0; i < n; i++) {
			var execs = EXEC[moves[i]] || [];
			var cur = {};
			for (var key in best[i]) {
				var from = best[i][key];
				for (var e = 0; e < execs.length; e++) {
					var ex = execs[e];
					var hi = ex.hand == 'L' ? 0 : 1;
					for (var g = 0; g < ex.need.length; g++) {
						var need = ex.need[g];
						var cost = from.cost + ex.cost;
						var regrip = null;
						if (key[hi] != need) {
							cost += REGRIP_COST;
							regrip = { hand: ex.hand, from: key[hi], to: need };
						}
						var after = ex.next ? ex.next[need] : need;
						var nk = hi == 0 ? after + key[1] : key[0] + after;
						if (!cur[nk] || cost < cur[nk].cost - 1e-9) {
							cur[nk] = {
								cost: cost,
								prev: key,
								exec: ex,
								regrip: regrip,
								gripHand: need
							};
						}
					}
				}
			}
			best.push(cur);
		}
		// pick the cheapest end state and walk back
		var endKey = null;
		for (var key in best[n]) {
			if (endKey === null || best[n][key].cost < best[n][endKey].cost) {
				endKey = key;
			}
		}
		var steps = [];
		var regrips = 0;
		var key = endKey;
		for (var i = n; i > 0; i--) {
			var node = best[i][key];
			var ex = node.exec;
			var hi = ex.hand == 'L' ? 0 : 1;
			var grip = hi == 0 ? node.gripHand + node.prev[1] : node.prev[0] + node.gripHand;
			var rg = [];
			if (node.regrip) {
				regrips++;
				rg.push({
					hand: node.regrip.hand,
					from: node.regrip.from,
					to: node.regrip.to,
					text: regripText(node.regrip.hand, node.regrip.from, node.regrip.to)
				});
			}
			steps.unshift({
				move: moves[i - 1],
				hand: ex.hand,
				fingers: ex.fingers,
				text: ex.text,
				at: ex.at,
				dir: ex.dir,
				half: moves[i - 1].length == 2 && moves[i - 1][1] == '2',
				regrips: rg,
				before: { 'L': node.prev[0], 'R': node.prev[1] },
				grip: { 'L': grip[0], 'R': grip[1] },
				after: { 'L': key[0], 'R': key[1] }
			});
			key = node.prev;
		}
		return {
			start: { 'L': key ? key[0] : 'h', 'R': key ? key[1] : 'h' },
			steps: steps,
			regrips: regrips,
			cost: endKey === null ? 0 : best[n][endKey].cost
		};
	}

	function gripName(g) {
		return { 'h': 'thumb on the front', 't': 'thumb on top', 'b': 'thumb underneath' }[g];
	}

	return {
		plan: plan,
		EXEC: EXEC,
		gripName: gripName,
		HAND_WORD: HAND_WORD
	};
})();

if (typeof module !== 'undefined' && module.exports) {
	module.exports = xcfingers;
}
