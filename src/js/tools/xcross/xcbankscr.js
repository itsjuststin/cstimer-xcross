"use strict";

/**
 * Scramble type "xcbank": draws from the bank of 10,000 pre-graded scrambles in
 * xcbank.js. The length option picks the difficulty: one digit is the longest
 * allowed shortest-X-cross (e.g. 6 = scrambles with an X-cross of 6 moves or
 * fewer), two digits give a range (e.g. 78 = exactly 7 or 8 moves).
 */
var xcbank = (function() {
	var MOVES = [];
	var pools = null; // pools[len] = [packed scrambles]
	var total = 0;

	function load() {
		if (pools) {
			return;
		}
		for (var f = 0; f < 6; f++) {
			for (var p = 0; p < 3; p++) {
				MOVES.push('URFDLB'.charAt(f) + ['', '2', "'"][p]);
			}
		}
		pools = [];
		for (var i = 0; i < 10; i++) {
			pools[i] = [];
		}
		var items = xcbankData.split(',');
		for (var i = 0; i < items.length; i++) {
			var len = items[i].charCodeAt(0) - 48;
			if (len >= 0 && len <= 9 && items[i].length > 10) {
				pools[len].push(items[i]);
				total++;
			}
		}
	}

	function decode(packed) {
		var out = [];
		for (var i = 1; i < packed.length; i++) {
			out.push(MOVES[packed.charCodeAt(i) - 65]);
		}
		return out.join(' ');
	}

	function range(length) {
		length = ~~length;
		if (length <= 0) {
			return [0, 9];
		}
		if (length < 10) {
			return [0, length];
		}
		var lo = ~~(length / 10) % 10;
		var hi = length % 10;
		return lo <= hi ? [lo, hi] : [hi, lo];
	}

	/** number of bank scrambles for a length setting */
	function count(length) {
		load();
		var r = range(length);
		var n = 0;
		for (var l = r[0]; l <= r[1]; l++) {
			n += pools[l].length;
		}
		return n;
	}

	function getScramble(type, length) {
		load();
		var r = range(length);
		var n = count(length);
		if (n == 0) {
			r = [0, 9];
			n = total;
		}
		var k = mathlib.rn(n);
		for (var l = r[0]; l <= r[1]; l++) {
			if (k < pools[l].length) {
				return decode(pools[l][k]);
			}
			k -= pools[l].length;
		}
		return decode(pools[8][0]);
	}

	scrMgr.reg('xcbank', getScramble);

	return {
		count: count,
		size: function() {
			load();
			return total;
		}
	};
})();
