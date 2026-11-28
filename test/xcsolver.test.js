// node test/xcsolver.test.js
var xc = require('../src/js/tools/xcross/xcsolver.js');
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

function isXCrossSolved(cube) {
	// white cross on D plus at least one solved F2L pair
	var down = cube.centerColor(3);
	var ok = true;
	var crossOk = cube.st.every(function(s) {
		var isCrossEdge = s.home[1] == 1 && Math.abs(s.home[0]) + Math.abs(s.home[2]) == 1; // white edges (home on U in scramble frame)
		if (!isCrossEdge) return true;
		return s.c == cube.centerColor(xc.normalFace(s.n));
	});
	if (!crossOk) return false;
	for (var i = 0; i < 4; i++) {
		var fs = xc.SLOTS[i].faces;
		var a = cube.centerColor(fs[0]), b = cube.centerColor(fs[1]);
		var pieces = cube.findPiece(down + a + b).concat(cube.findPiece(a + b));
		if (pieces.every(function(s) { return s.c == cube.centerColor(xc.normalFace(s.n)); })) return true;
	}
	return false;
}

// basic move sanity: sexy move has order 6, T-perm order 2
var c = new xc.Cube();
for (var i = 0; i < 6; i++) c.apply("R U R' U'");
assert(c.st.every(function(s) { return s.p.join() == s.home.join(); }), 'sexy^6');
c.apply("R U R' U' R' F R2 U' R' U' R U R' F'").apply("R U R' U' R' F R2 U' R' U' R U R' F'");
assert(c.st.every(function(s) { return s.p.join() == s.home.join(); }), 'T^2');
c.apply("M2 E2 S2 x y z Rw Lw' u d' f b2");

var t0 = Date.now();
xc.analyze("R U F", {});
console.log('table init + first solve ms', Date.now() - t0);

var N = +process.argv[2] || 200;
var tot = 0, totCross = 0, worst = 0, hist = {};
for (var k = 0; k < N; k++) {
	var scr = rndScramble(22, k + 1);
	var t = Date.now();
	var res = xc.analyze(scr, {});
	var dt = Date.now() - t;
	worst = Math.max(worst, dt);
	tot += dt;
	var best = res.cands[0];
	hist[res.bestLen] = (hist[res.bestLen] || 0) + 1;
	totCross += res.crossOpt;
	// verify a spread of candidates
	[0, 1, 2, res.cands.length - 1, res.cands.length >> 1].forEach(function(ci) {
		var cand = res.cands[ci];
		if (!cand) return;
		var cube = xc.heldCube(scr, cand.ori).apply(cand.moves.join(' '));
		assert(isXCrossSolved(cube), 'candidate not solved: ' + scr + ' // ' + cand.moves.join(' '));
		assert.equal(cube.centerColor(3), 'W');
		assert.equal(cube.centerColor(2), xc.ORIENTATIONS[cand.ori].front);
	});
	assert(res.bestLen <= res.crossOpt + 9 && res.bestLen >= res.crossOpt);
	if (k < 5) {
		var ctp = xc.crossThenPair(scr, best.ori, best.pair);
		console.log('   cross+pair:', ctp.cross.join(' '), '+', ctp.pair.join(' '), '=', ctp.total);
		console.log(scr, '| cross', res.crossOpt, '| xcross', res.slotOpt.join(','), '| best:', xc.ORIENTATIONS[best.ori].rot, '//', best.moves.join(' '), '(' + best.cost.toFixed(2) + ')', 'cands', res.cands.length, dt + 'ms');
	}
}
console.log('avg ms', (tot / N).toFixed(1), 'worst ms', worst, 'avg cross', (totCross / N).toFixed(2), 'xcross len histogram', JSON.stringify(hist));
console.log('OK');
