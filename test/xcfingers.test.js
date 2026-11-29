// node test/xcfingers.test.js
// The finger plan must be internally consistent for any move sequence.
var fing = require('../src/js/tools/xcross/xcfingers.js');
var assert = require('assert');

var MOVES = [];
'URFDLB'.split('').forEach(function(f) { ['', '2', "'"].forEach(function(s) { MOVES.push(f + s); }); });
var WRIST_NEXT = {
	'R': { h: 't', b: 'h' }, "R'": { h: 'b', t: 'h' }, 'R2': { b: 't', t: 'b' },
	"L'": { h: 't', b: 'h' }, 'L': { h: 'b', t: 'h' }, 'L2': { b: 't', t: 'b' }
};

function check(moves) {
	var p = fing.plan(moves);
	assert.equal(p.steps.length, moves.length);
	var cur = { L: p.start.L, R: p.start.R };
	var regrips = 0;
	p.steps.forEach(function(s, i) {
		assert.equal(s.move, moves[i]);
		assert.deepEqual(s.before, cur, 'grip before move ' + (i + 1) + ' of ' + moves.join(' '));
		// a regrip changes only the hand that is about to turn
		var other = s.hand == 'L' ? 'R' : 'L';
		assert.equal(s.grip[other], cur[other]);
		if (s.grip[s.hand] != cur[s.hand]) {
			assert.equal(s.regrips.length, 1, 'unreported regrip');
			assert.equal(s.regrips[0].hand, s.hand);
			assert.equal(s.regrips[0].from, cur[s.hand]);
			assert.equal(s.regrips[0].to, s.grip[s.hand]);
			regrips++;
		} else {
			assert.equal(s.regrips.length, 0);
		}
		// wrist turns move the thumb, flicks do not
		var face = s.move[0];
		if (face == 'R' || face == 'L') {
			assert.equal(s.hand, face);
			assert.deepEqual(s.fingers, ['wrist']);
			assert.equal(s.after[s.hand], WRIST_NEXT[s.move][s.grip[s.hand]], 'wrist turn from an impossible grip: ' + s.move + ' from ' + s.grip[s.hand]);
		} else {
			assert.equal(s.after[s.hand], s.grip[s.hand]);
			assert(s.fingers[0] != 'wrist');
		}
		assert.equal(s.after[other], s.grip[other]);
		assert(s.text.length > 15 && s.at.length == 3 && s.dir.length == 3);
		// a double turn uses two fingers or the wrist
		if (s.half && s.fingers[0] != 'wrist') assert.equal(s.fingers.length, 2);
		cur = { L: s.after.L, R: s.after.R };
	});
	assert.equal(p.regrips, regrips);
	return p;
}

// every way of making a move must push its contact point the way that layer really turns
var xc = require('../src/js/tools/xcross/xcsolver.js');
Object.keys(fing.EXEC).forEach(function(move) {
	var mv = xc.parseMove(move);
	fing.EXEC[move].forEach(function(ex) {
		var to = xc.rot(ex.at, mv.axis, mv.dir * (mv.pow == 3 ? -1 : 1));
		var dot = (to[0] - ex.at[0]) * ex.dir[0] + (to[1] - ex.at[1]) * ex.dir[1] + (to[2] - ex.at[2]) * ex.dir[2];
		assert(xc.inLayers(mv, ex.at.map(Math.round)) || Math.abs(ex.at[mv.axis]) >= 1, move + ': contact point is not on the turning layer');
		if (mv.pow != 2) {
			assert(dot > 0, move + ' by ' + ex.hand + ' ' + ex.fingers[0] + ' pushes the wrong way');
		} else {
			assert(dot != 0, move + ': push direction does not turn the layer');
		}
	});
});

// known sequences: the standard triggers need no regrip
assert.equal(check("R U R' U'".split(' ')).regrips, 0);
assert.equal(check("R' F R F'".split(' ')).regrips, 0);
assert.equal(check("L' U' L U".split(' ')).regrips, 0);
// R three times in a row cannot be done without letting go
assert(check('R R R'.split(' ')).regrips >= 1);

var s = 7;
function rnd(k) { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % k; }
var total = 0;
for (var k = 0; k < 3000; k++) {
	var moves = [];
	var last = -1;
	var n = 1 + rnd(11);
	while (moves.length < n) {
		var m = rnd(18);
		if (~~(m / 3) == last) continue;
		last = ~~(m / 3);
		moves.push(MOVES[m]);
	}
	total += check(moves).regrips;
}
console.log('OK 3000 random sequences, average regrips', (total / 3000).toFixed(2));
