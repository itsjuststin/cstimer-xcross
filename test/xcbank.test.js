// node test/xcbank.test.js [sample]
// Checks the X-cross practice bank: 10,000 distinct, well-formed scrambles whose
// stored difficulty matches the solver.
var fs = require('fs');
var path = require('path');
var assert = require('assert');
var xc = require('../src/js/tools/xcross/xcsolver.js');

var src = fs.readFileSync(path.join(__dirname, '../src/js/tools/xcross/xcbank.js'), 'utf8');
var data = /var xcbankData = "([^"]+)";/.exec(src)[1].split(',');
var MOVES = [];
'URFDLB'.split('').forEach(function(f) { ['', '2', "'"].forEach(function(s) { MOVES.push(f + s); }); });

assert.equal(data.length, 10000, 'bank size');
var seen = {};
var hist = {};
data.forEach(function(item) {
	assert(/^[2-9][A-R]{14,26}$/.test(item), 'malformed entry ' + item);
	assert(!seen[item.substring(1)], 'duplicate scramble');
	seen[item.substring(1)] = true;
	hist[item[0]] = (hist[item[0]] || 0) + 1;
	// no face twice in a row
	for (var i = 2; i < item.length; i++) {
		assert(~~((item.charCodeAt(i) - 65) / 3) != ~~((item.charCodeAt(i - 1) - 65) / 3), 'repeated face in ' + item);
	}
});

var sample = +process.argv[2] || 200;
for (var k = 0; k < sample; k++) {
	var item = data[(k * 7919) % data.length];
	var scr = item.substring(1).split('').map(function(c) { return MOVES[c.charCodeAt(0) - 65]; }).join(' ');
	var coords = xc.getCoords(xc.heldCube(scr, 0));
	var best = 99;
	for (var s = 0; s < 4; s++) {
		var r = xc.solveXCross(coords, s, 0, 1, 12);
		if (r.opt != -1 && r.opt < best) best = r.opt;
	}
	assert.equal(Math.min(best, 9), +item[0], 'stored difficulty wrong for ' + scr);
}
console.log('OK', data.length, 'scrambles;', sample, 'difficulties re-solved; by length', JSON.stringify(hist));
