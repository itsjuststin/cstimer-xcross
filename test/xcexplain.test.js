// node test/xcexplain.test.js [count]
// Builds a full tutorial for many random scrambles and checks its invariants.
var xc = require('../src/js/tools/xcross/xcsolver.js');
var ex = require('../src/js/tools/xcross/xcexplain.js');
var assert = require('assert');

function rndScramble(n, seed) {
	var s = seed;
	function rnd(k) { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) % k; }
	var out = [], last = -1, last2 = -1;
	while (out.length < n) {
		var f = rnd(6);
		if (f == last || (f % 3 == last % 3 && f == last2)) continue;
		out.push("URFDLB"[f] + ["", "2", "'"][rnd(3)]);
		last2 = last; last = f;
	}
	return out.join(' ');
}

var N = +process.argv[2] || 150;
var kinds = {};
var samples = {};
var fronts = ['auto', 'G', 'R', 'B', 'O'];
for (var k = 0; k < N; k++) {
	var scr = rndScramble(20 + k % 5, 1000 + k);
	if (k % 25 == 7) scr += " Rw' Uw2"; // scrambles with wide moves must still work
	var front = fronts[k % 5];
	var an = xc.analyze(scr, { front: front });
	var ranked = ex.pickBest(scr, an, 120);
	assert(ranked.length > 0, 'no candidates: ' + scr);
	var tut = ex.build(scr, ranked[0], an);
	var n = tut.moves.length;

	// the solution really is an x-cross from the stated grip
	assert(tut.states[n].solved, 'not solved: ' + scr);
	var cube = new xc.Cube().apply(scr).apply(tut.ori.rot);
	assert.equal(cube.centerColor(3), 'W', 'white must be on the bottom: ' + scr);
	assert.equal(cube.centerColor(2), tut.ori.front);
	if (front != 'auto') assert.equal(tut.ori.front, front, 'front preference ignored');

	// every move is explained and belongs to exactly one phase
	assert.equal(tut.steps.length, n);
	var covered = 0;
	tut.phases.forEach(function(p) { covered += p.to - p.from + 1; assert(p.goal.length > 3); });
	assert.equal(covered, n);
	tut.steps.forEach(function(s, i) {
		assert(s.text.length > 20, 'empty explanation for move ' + (i + 1) + ' of ' + scr);
		assert(s.finger.length > 10);
		assert(s.fingerStep && s.fingerStep.move == s.move);
		assert(!/undefined|NaN|\[object/.test(s.text + s.finger), 'bad text: ' + s.text);
	});
	assert.equal(tut.hints.length, 4);
	// hints 1-3 must not leak the moves of the solution
	for (var h = 0; h < 3; h++) {
		assert(!/\b[URFDLB][2']?( [URFDLB][2']?){2,}/.test(tut.hints[h].text), 'hint leaks moves: ' + tut.hints[h].text);
	}
	assert(tut.principles.length >= 8);
	if (n > 0) {
		// cross-then-pair is itself an X-cross, so it can never beat the shortest one for this pair
		assert(tut.baseline && tut.baseline.total >= ranked[0].slotOpt, 'cross+pair shorter than the optimal x-cross? ' + scr);
		assert(n <= ranked[0].slotOpt + 1);
		assert(!/saves (0|-\d+) moves/.test(tut.summary.join(' ')), 'nonsense saving: ' + tut.summary.join(' '));
	}
	var kind = tut.summary[0].split('.')[0];
	kinds[kind] = (kinds[kind] || 0) + 1;
	if (!samples[kind]) samples[kind] = scr;
}
console.log(JSON.stringify(kinds));
console.log(JSON.stringify(samples, null, 1));
console.log('OK', N, 'tutorials');
