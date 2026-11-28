var xc = require('../src/js/tools/xcross/xcsolver.js');
var ex = require('../src/js/tools/xcross/xcexplain.js');
var scrs = process.argv.slice(2);
if (!scrs.length) scrs = ["F2 B L2 F L' D' U2 F' U2 D B R' U L2 F' L U F2 U' L' B2 R2", "B L2 U2 F2 D U L D B' L2 F2 R' U D2 R' L2 F2 L' F' B L U"];
scrs.forEach(function(scr) {
	var t = Date.now();
	var an = xc.analyze(scr, {});
	var best = ex.pickBest(scr, an)[0];
	var tut = ex.build(scr, best, an);
	console.log('\n=== ' + scr + '  (' + (Date.now() - t) + 'ms)');
	console.log(tut.hold);
	console.log('SOLUTION:', tut.moves.join(' '), '| slot', tut.slotName, '| cost-first was', an.cands[0].moves.join(' '));
	tut.summary.forEach(function(l) { console.log(' *', l); });
	tut.hints.forEach(function(h, i) { console.log(' HINT', i + 1, h.title + ':', h.text); });
	tut.phases.forEach(function(p) { console.log(' PHASE', p.moves.join(' '), '->', p.goal); });
	tut.steps.forEach(function(s, i) { console.log('  ' + (i + 1) + '. ' + s.move + ' — ' + s.text + '\n       [fingers] ' + s.finger); });
	if (process.env.PRIN) tut.principles.forEach(function(p) { console.log(' P', p.title, '|', p.here); });
});
