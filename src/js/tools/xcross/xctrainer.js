"use strict";

/**
 * X-Cross trainer (white cross): csTimer tool.
 *
 * In the tools panel it shows the scramble on a 3D cube and gives step-by-step
 * hints about which pieces to watch (without giving the moves away). The
 * "tutorial" button opens a dialog with an animated, explained walkthrough of
 * an X-cross for the current scramble.
 */
var xctrainer = ISCSTIMER && execMain(function() {

	var xc = xcsolver;
	var CN = xc.COLOR_NAME;
	var TOOL_NAME = 'X-Cross Trainer';
	var FRONT_KEYS = ['a', 'G', 'R', 'B', 'O'];
	var HAND_COLORS = { 'L': '#0b8f83', 'R': '#c2255c' };
	var FRONT_NAMES = ['auto (best for fingers)', 'green', 'red', 'blue', 'orange'];

	var cache = {}; // key -> {analysis, ranked}
	var toolState = null; // state of the tool panel instance

	function getColors() {
		var m = (kernel.getProp('colcube') || '').match(/#[0-9a-fA-F]{3}/g);
		if (!m || m.length < 6) {
			return xccube3d.DEFAULT_COLORS;
		}
		return {
			'Y': m[0], 'O': m[1], 'B': m[2], 'W': m[3], 'R': m[4], 'G': m[5]
		};
	}

	function frontPref() {
		var v = kernel.getProp('xcFront', 'a');
		return v == 'a' ? 'auto' : v;
	}

	function compute(scramble) {
		var key = frontPref() + '|' + scramble;
		if (!cache[key]) {
			cache = {};
			var analysis = xc.analyze(scramble, {
				front: frontPref()
			});
			cache[key] = {
				analysis: analysis,
				ranked: xcexplain.pickBest(scramble, analysis, 120),
				tuts: {}
			};
		}
		return cache[key];
	}

	function getTutorial(scramble, cand) {
		var data = compute(scramble);
		cand = cand || data.ranked[0];
		if (!cand) {
			return null;
		}
		var key = cand.ori + '|' + cand.moves.join(' ');
		if (!data.tuts[key]) {
			data.tuts[key] = xcexplain.build(scramble, cand, data.analysis);
		}
		return data.tuts[key];
	}

	function lower(s) {
		return s.charAt(0).toLowerCase() + s.substring(1);
	}

	function esc(s) {
		return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	}

	function swatch(colors, cols) {
		var out = '';
		for (var i = 0; i < cols.length; i++) {
			out += '<i class="xc-sw" style="background:' + colors[cols[i]] + '"></i>';
		}
		return '<span class="xc-sws">' + out + '</span>';
	}

	// ------------------------------------------------------------------
	// tools panel
	// ------------------------------------------------------------------

	function renderTool(fdiv) {
		closeTool();
		var scramble = tools.getCurScramble()[1];
		var root = $('<div class="xct"/>');
		var canvas = $('<canvas class="xct-cube"/>');
		var side = $('<div class="xct-side"/>');
		var head = $('<div class="xct-head"/>').html('<b>X-cross</b> &middot; white');
		var hintBtn = $('<span class="click"/>').html('hint');
		var tutBtn = $('<span class="click"/>').html('tutorial');
		var resetBtn = $('<span class="click"/>').html('hide').hide();
		var info = $('<div class="xct-info"/>').html('Hints show which pieces to watch, not the moves.');
		var hints = $('<div class="xct-hints"/>');
		side.append(head, $('<div class="xct-btns"/>').append(hintBtn, ' ', tutBtn, ' ', resetBtn), info);
		root.append(canvas, side, hints);
		fdiv.empty().append(root).addClass('xct-host');

		var viewer = new xccube3d.Viewer(canvas[0], {
			colors: getColors(),
			mirror: true
		});
		var scrambled = new xc.Cube().apply(scramble);
		viewer.setCube(scrambled);
		var st = {
			fdiv: fdiv,
			viewer: viewer,
			level: 0,
			scramble: scramble
		};
		toolState = st;

		function showLevel() {
			var tut = getTutorial(scramble);
			if (!tut) {
				info.html('No X-cross found for this scramble.');
				return;
			}
			if (st.level == 1) {
				// turn the cube into the solving grip, then light up the pieces
				var rots = xc.parseAlg(tut.ori.rot).map(function(m) { return m.str; });
				var k = 0;
				var next = function() {
					if (toolState != st) {
						return;
					}
					if (k < rots.length) {
						viewer.move(rots[k++], 450, next);
					} else {
						viewer.setFocus(tut.focus);
					}
				};
				next();
			}
			hints.empty();
			for (var i = 0; i < st.level; i++) {
				var h = tut.hints[i];
				var row = $('<div class="xct-hint"/>');
				row.append($('<b/>').text((i + 1) + '. ' + h.title + ': '));
				row.append(document.createTextNode(h.text));
				if (i == 0) {
					row.append(' ', swatch(getColors(), ['W', tut.pair[0], tut.pair[1]]), ' ', swatch(getColors(), [tut.pair[0], tut.pair[1]]));
				}
				hints.append(row);
			}
			info.html(st.level < tut.hints.length ? 'Hint ' + st.level + ' of ' + tut.hints.length + '. Drag the cube to look around.' : 'That is all without the solution &mdash; open the tutorial for the full walkthrough.');
			hintBtn.html(st.level < tut.hints.length ? 'next hint' : 'hint');
			if (st.level >= tut.hints.length) {
				hintBtn.hide();
			}
			resetBtn.show();
			hints[0].scrollTop = hints[0].scrollHeight;
		}

		hintBtn.click(function() {
			st.level++;
			showLevel();
		});
		resetBtn.click(function() {
			renderTool(fdiv);
		});
		tutBtn.click(function() {
			openTutorial(scramble);
		});
	}

	function closeTool() {
		if (toolState) {
			toolState.fdiv.removeClass('xct-host');
			toolState.viewer.destroy();
			toolState = null;
		}
	}

	function execFunc(fdiv, signal) {
		if (!fdiv) {
			closeTool();
			return;
		}
		if (!tools.isPuzzle('333') || !tools.getCurScramble()[1]) {
			closeTool();
			fdiv.html(IMAGE_UNAVAILABLE);
			return;
		}
		if (signal == 'property' && toolState && toolState.scramble == tools.getCurScramble()[1] && $.contains(fdiv[0], toolState.viewer.canvas)) {
			toolState.viewer.setColors(getColors());
			return;
		}
		renderTool(fdiv);
	}

	// ------------------------------------------------------------------
	// tutorial dialog
	// ------------------------------------------------------------------

	var dlg = null;

	function openTutorial(scramble, cand) {
		var data = compute(scramble);
		var tut = getTutorial(scramble, cand);
		if (!tut) {
			return;
		}
		closeTutorial();
		var colors = getColors();

		// timeline: whole-cube rotation into the grip, then the solution
		var rots = xc.parseAlg(tut.ori.rot).map(function(m) { return m.str; });
		var items = [];
		for (var i = 0; i < rots.length; i++) {
			items.push({ kind: 'rot', move: rots[i] });
		}
		for (var i = 0; i < tut.moves.length; i++) {
			items.push({ kind: 'move', move: tut.moves[i], step: i });
		}
		var cubes = [new xc.Cube().apply(scramble)];
		for (var i = 0; i < items.length; i++) {
			cubes.push(cubes[i].clone().move(items[i].move));
		}
		var nRot = rots.length;
		var total = items.length;

		var root = $('<div class="xcd" tabindex="0"/>');
		var left = $('<div class="xcd-left"/>');
		var right = $('<div class="xcd-right"/>');
		var canvas = $('<canvas class="xcd-cube"/>');
		var algDiv = $('<div class="xcd-alg"/>');
		var ctl = $('<div class="xcd-ctl"/>');
		var opt = $('<div class="xcd-opt"/>');
		var now = $('<div class="xcd-now"/>');
		var handLine = $('<div class="xcd-handline"/>');
		left.append($('<div class="xcd-cubewrap"/>').append(canvas), handLine, algDiv, ctl, opt);
		root.append(left, right);

		// --- move strip ---
		var algSpans = [];
		var startSpan = $('<span class="xcd-mv xcd-start"/>').text('scramble').click(function() { jump(0); });
		algDiv.append(startSpan);
		for (var i = 0; i < total; i++) {
			if (i == nRot) {
				algDiv.append('<span class="xcd-sep">|</span>');
			}
			var sp = $('<span class="xcd-mv"/>').text(items[i].move).addClass(items[i].kind == 'rot' ? 'xcd-rot' : '');
			sp.click((function(i) {
				return function() { jumpAnimated(i + 1); };
			})(i));
			algSpans.push(sp);
			algDiv.append(sp);
		}

		// --- transport ---
		function btn(label, title, fn) {
			return $('<input type="button" class="xcd-btn"/>').val(label).attr('title', title).click(function() {
				fn();
				root.focus();
			});
		}
		var playBtn = btn('▶ play', 'Play / pause (space)', function() {
			player.playing ? pause() : play();
		});
		ctl.append(
			btn('⏮', 'Back to the scramble (Home)', function() { jump(0); }),
			btn('◀', 'Previous move (left arrow)', function() { stepBack(); }),
			playBtn,
			btn('▶❘', 'Next move (right arrow)', function() { pause(); stepFwd(); }),
			btn('⏭', 'Finished X-cross (End)', function() { jump(total); })
		);

		var showHandsOn = true;

		// --- options ---
		var speedSel = $('<select/>');
		[['0.5', 'slow'], ['1', 'normal'], ['2', 'fast']].forEach(function(o) {
			speedSel.append($('<option/>').val(o[0]).text(o[1]));
		});
		speedSel.val(String(kernel.getProp('xcSpeed', 1)));
		speedSel.change(function() {
			kernel.setProp('xcSpeed', +speedSel.val());
			root.focus();
		});
		var frontSel = $('<select/>');
		for (var i = 0; i < FRONT_KEYS.length; i++) {
			frontSel.append($('<option/>').val(FRONT_KEYS[i]).text(FRONT_NAMES[i]));
		}
		frontSel.val(kernel.getProp('xcFront', 'a'));
		frontSel.change(function() {
			kernel.setProp('xcFront', frontSel.val());
			openTutorial(scramble);
		});

		function check(label, on, fn) {
			var cb = $('<input type="checkbox"/>').prop('checked', on).change(function() {
				fn(cb.prop('checked'));
				root.focus();
			});
			return $('<label/>').append(cb, label);
		}
		opt.append(
			$('<label/>').append('speed ', speedSel),
			$('<label/>').append('front ', frontSel),
			check('highlight pieces', true, function(on) { viewer.setFocus(on ? tut.focus : null); }),
			check('hidden faces', true, function(on) { viewer.setMirror(on); }),
			check('face letters', true, function(on) { viewer.setLabels(on); }),
			check('hands', true, function(on) {
				showHandsOn = on;
				showHandsStatic();
			})
		);

		// --- right side: tabs ---
		var tabs = $('<div class="xcd-tabs"/>');
		var body = $('<div class="xcd-body"/>');
		right.append(tabs, body);
		var panes = {};
		var tabBtns = {};

		function addTab(key, label, pane) {
			panes[key] = pane.addClass('xcd-pane');
			tabBtns[key] = $('<span class="xcd-tab"/>').text(label).click(function() { showTab(key); });
			tabs.append(tabBtns[key]);
			body.append(pane);
		}

		function showTab(key) {
			for (var k in panes) {
				panes[k].toggle(k == key);
				tabBtns[k].toggleClass('enable', k == key);
			}
		}

		// walkthrough pane
		var walk = $('<div/>');
		var cards = []; // [pos, element]
		var plan = $('<div class="xcd-plan"/>');
		plan.append($('<div class="xcd-h"/>').text('The plan for this scramble'));
		plan.append($('<div class="xcd-pair"/>').append(
			'Pair: ', swatch(colors, ['W', tut.pair[0], tut.pair[1]]), ' ' + esc(tut.states[0].corner.name) + ' + ',
			swatch(colors, [tut.pair[0], tut.pair[1]]), ' ' + esc(tut.states[0].edge.name) + ' &rarr; ' + esc(tut.slotWords) + ' slot'));
		for (var i = 0; i < tut.summary.length; i++) {
			plan.append($('<p/>').text(tut.summary[i]));
		}
		var ol = $('<ol class="xcd-phases"/>');
		for (var i = 0; i < tut.phases.length; i++) {
			var ph = tut.phases[i];
			ol.append($('<li/>').append($('<b/>').text(ph.moves.join(' ')), ' — ' + lower(esc(ph.goal))));
		}
		plan.append(ol);
		walk.append(plan);

		function addCard(pos, cls, head, textParts) {
			var card = $('<div class="xcd-card"/>').addClass(cls);
			card.append($('<div class="xcd-card-h"/>').html(head));
			for (var i = 0; i < textParts.length; i++) {
				card.append(textParts[i]);
			}
			card.click(function() {
				if (pos == 0) {
					jump(0);
				} else {
					jumpAnimated(pos);
				}
				root.focus();
			});
			cards.push([pos, card]);
			walk.append(card);
			return card;
		}
		addCard(0, 'xcd-card-setup', 'Scramble', [
			$('<p/>').text(scramble),
			$('<p/>').text('Scrambled with white on top and green in front.')
		]);
		if (nRot > 0) {
			addCard(nRot, 'xcd-card-setup', 'Grip: <span class="xcd-big">' + esc(tut.ori.rot) + '</span>', [
				$('<p/>').text(tut.hold),
				$('<p/>').text(tut.hints[1].text),
				$('<p class="xcd-finger"/>').append($('<b/>').text('Starting grip: '), document.createTextNode(
					'left ' + xcfingers.gripName(tut.fingers.start.L) + ', right ' + xcfingers.gripName(tut.fingers.start.R) + '. ' +
					(tut.fingers.regrips ? 'This solution needs ' + tut.fingers.regrips + ' regrip' + (tut.fingers.regrips == 1 ? '' : 's') + '; they are marked on the moves.' : 'From there the whole solution flows without a regrip.')))
			]);
		}
		for (var i = 0; i < tut.steps.length; i++) {
			var stp = tut.steps[i];
			var ph = tut.phases[stp.phase];
			if (ph.from == i) {
				walk.append($('<div class="xcd-phase"/>').append(
					$('<b/>').text('Stage ' + (stp.phase + 1) + ': ' + ph.moves.join(' ')), ' — ' + lower(esc(ph.goal))));
			}
			addCard(nRot + i + 1, stp.good ? 'xcd-card-good' : '', '<span class="xcd-n">' + (i + 1) + '</span><span class="xcd-big">' + esc(stp.move) + '</span>', [
				$('<p/>').append($('<b/>').text('Why: '), document.createTextNode(stp.text)),
				stp.regrip ? $('<p class="xcd-regrip"/>').append($('<b/>').text('Regrip first: '), document.createTextNode(stp.regrip.replace(/^Regrip your /, ''))) : null,
				$('<p class="xcd-finger"/>').append($('<b/>').text('Fingers: '), document.createTextNode(stp.finger))
			]);
		}
		walk.append($('<div class="xcd-done"/>').append(
			$('<b/>').text('X-cross: ' + tut.moves.join(' ') + '  (' + tut.moves.length + ' moves)'),
			$('<p/>').text('Next: keep white on the bottom and look for the second pair in the top layer — three slots are still open, so nearly any pair has room to go in.')));

		// principles pane
		var prin = $('<div/>');
		prin.append($('<div class="xcd-h"/>').text('How to build an X-cross, every time'));
		for (var i = 0; i < tut.principles.length; i++) {
			var p = tut.principles[i];
			var pc = $('<div class="xcd-prin"/>');
			pc.append($('<div class="xcd-prin-h"/>').text(p.title), $('<p/>').text(p.body));
			if (p.here) {
				pc.append($('<p class="xcd-here"/>').text(p.here));
			}
			prin.append(pc);
		}

		// other pairs pane
		var other = $('<div/>');
		other.append($('<div class="xcd-h"/>').text('All four pairs for this scramble'));
		other.append($('<p/>').text('Each row is the most comfortable X-cross found for that pair. Click one to load it into the walkthrough.'));
		var seenSlot = {};
		for (var i = 0; i < data.ranked.length; i++) {
			var c = data.ranked[i];
			if (seenSlot[c.slot]) {
				continue;
			}
			seenSlot[c.slot] = true;
			var row = $('<div class="xcd-alt"/>').toggleClass('enable', c == tut.cand);
			row.append(swatch(colors, ['W', c.pair[0], c.pair[1]]), ' ',
				$('<b/>').text(CN[c.pair[0]] + '–' + CN[c.pair[1]] + ' pair'),
				' · ' + c.len + ' moves · ' + CN[xc.ORIENTATIONS[c.ori].front] + ' front',
				$('<div class="xcd-altalg"/>').text(c.moves.join(' ')));
			row.click((function(c) {
				return function() { openTutorial(scramble, c); };
			})(c));
			other.append(row);
		}
		var crossBest = null;
		for (var i = 0; i < data.analysis.crossSols.length; i++) {
			var rel = data.analysis.crossSols[i].map(function(m) { return xc.relabel(m, tut.cand.ori); });
			var cost = xc.algCost(rel);
			if (!crossBest || cost < crossBest[0]) {
				crossBest = [cost, rel];
			}
		}
		other.append($('<div class="xcd-h"/>').text('For comparison'));
		if (crossBest) {
			other.append($('<p/>').append($('<b/>').text('Cross only: '), document.createTextNode(crossBest[1].join(' ') + '  (' + crossBest[1].length + ' moves)')));
		}
		if (tut.baseline) {
			other.append($('<p/>').append($('<b/>').text('Cross, then the ' + tut.pairName + ' pair: '),
				document.createTextNode(tut.baseline.cross.join(' ') + '  +  ' + tut.baseline.pair.join(' ') + '  (' + tut.baseline.total + ' moves)')));
		}
		other.append($('<p/>').append($('<b/>').text('X-cross: '), document.createTextNode(tut.moves.join(' ') + '  (' + tut.moves.length + ' moves)')));

		addTab('walk', 'Walkthrough', walk);
		addTab('prin', 'Principles', prin);
		addTab('other', 'Other pairs', other);
		showTab('walk');

		// --- viewer + player ---
		var viewer = new xccube3d.Viewer(canvas[0], {
			colors: colors,
			mirror: true,
			labels: true
		});
		viewer.setCube(cubes[0]);
		viewer.setFocus(tut.focus);
		var player = {
			pos: 0,
			playing: false,
			timer: 0
		};

		function speed() {
			return +speedSel.val() || 1;
		}

		function refresh(scroll) {
			startSpan.toggleClass('xcd-cur', player.pos == 0);
			for (var i = 0; i < total; i++) {
				algSpans[i].toggleClass('xcd-cur', i == player.pos - 1).toggleClass('xcd-past', i < player.pos - 1);
			}
			var cur = null;
			for (var i = 0; i < cards.length; i++) {
				var on = cards[i][0] == player.pos || (cards[i][0] == nRot && player.pos > 0 && player.pos < nRot);
				cards[i][1].toggleClass('xcd-cur', on);
				if (on) {
					cur = cards[i][1];
				}
			}
			if (cur && scroll !== false && panes['walk'].is(':visible')) {
				var b = body[0];
				var top = cur[0].offsetTop - b.offsetTop;
				var target = top - Math.max(8, (b.clientHeight - cur[0].offsetHeight) / 3);
				if (player.pos == 0) {
					target = 0;
				}
				$(b).stop(true).animate({ scrollTop: target }, 200);
			}
			playBtn.val(player.playing ? '❚❚ pause' : '▶ play');
			// one-line caption under the cube (the only text visible on small screens while playing)
			if (player.pos == 0) {
				now.text('Scramble position: white on top, green in front.');
			} else if (player.pos <= nRot) {
				now.text('Grip: ' + tut.ori.rot + ' — white on the bottom, ' + CN[tut.ori.front] + ' in front.');
			} else {
				var k = player.pos - nRot - 1;
				now.text((k + 1) + '/' + tut.moves.length + '  ' + tut.moves[k] + ' — ' + tut.steps[k].text);
			}
		}

		var GRIP_ANGLE = { 'h': 0, 't': Math.PI / 2, 'b': -Math.PI / 2 };

		function angles(g) {
			return { 'L': GRIP_ANGLE[g.L], 'R': GRIP_ANGLE[g.R] };
		}

		function handText(fs) {
			var who = (fs.hand == 'L' ? 'Left' : 'Right') + ' ' + (fs.fingers[0] == 'wrist' ? 'wrist' : fs.fingers.join(' + ') + (fs.fingers.length > 1 ? ' fingers' : fs.fingers[0] == 'thumb' ? '' : ' finger'));
			return '<i class="xcd-dot" style="background:' + HAND_COLORS[fs.hand] + '"></i><b>' + esc(who) + '</b> ' + (fs.fingers.length > 1 ? 'turn ' : 'turns ') + esc(fs.move);
		}

		function gripText(g) {
			return 'left ' + xcfingers.gripName(g.L) + ', right ' + xcfingers.gripName(g.R);
		}

		/** which way round a half turn goes, so that the layer follows the finger */
		function senseOf(fs) {
			var mv = xc.parseMove(fs.move);
			var to = xc.rot(fs.at, mv.axis, mv.dir);
			var dot = (to[0] - fs.at[0]) * fs.dir[0] + (to[1] - fs.at[1]) * fs.dir[1] + (to[2] - fs.at[2]) * fs.dir[2];
			return dot >= 0 ? 1 : -1;
		}

		function handPlan(fs, from, to, lift) {
			var isWrist = fs.fingers[0] == 'wrist';
			return {
				from: angles(from),
				to: angles(to),
				lift: lift || null,
				flick: isWrist || lift ? null : { hand: fs.hand, fingers: fs.fingers, at: fs.at, dir: fs.dir },
				active: { hand: lift || fs.hand, fingers: lift ? ['wrist'] : fs.fingers },
				colors: HAND_COLORS
			};
		}

		function setMarker(fs) {
			viewer.setMarker(showHandsOn && fs ? {
				at: fs.at,
				dir: fs.dir,
				half: fs.half,
				color: HAND_COLORS[fs.hand],
				label: (fs.hand == 'L' ? 'L ' : 'R ') + fs.fingers[0]
			} : null);
		}

		/** hands, arrow and caption for the position the player is resting at */
		function showHandsStatic() {
			var k = player.pos - nRot - 1;
			if (!showHandsOn || player.pos < nRot) {
				viewer.setHands(null);
				viewer.setMarker(null);
				handLine.html(player.pos < nRot ? 'Hands appear once the cube is in your solving grip.' : '');
				return;
			}
			if (k < 0) {
				var g = tut.fingers.start;
				viewer.setHands({ from: angles(g), to: angles(g), lift: null, flick: null, active: null, colors: HAND_COLORS });
				viewer.setMarker(null);
				handLine.html('<b>Starting grip:</b> ' + esc(gripText(g)) + '.');
				return;
			}
			var fs = tut.fingers.steps[k];
			viewer.setHands(handPlan(fs, fs.after, fs.after));
			setMarker(fs);
			handLine.html(handText(fs) + (fs.regrips.length ? ' <span class="xcd-rg">after a regrip</span>' : '') + '. Now: ' + esc(gripText(fs.after)) + '.');
		}

		function clearTimer() {
			if (player.timer) {
				clearTimeout(player.timer);
				player.timer = 0;
			}
		}

		function jump(pos) {
			clearTimer();
			player.playing = false;
			player.pos = pos;
			viewer.setCube(cubes[pos]);
			refresh();
			showHandsStatic();
		}

		function jumpAnimated(pos) {
			clearTimer();
			player.playing = false;
			player.pos = pos - 1;
			viewer.setCube(cubes[pos - 1]);
			stepFwd();
		}

		function stepFwd(cb) {
			if (player.pos >= total) {
				player.playing = false;
				refresh();
				return;
			}
			clearTimer();
			if (viewer.isAnimating()) {
				viewer.setCube(cubes[player.pos]);
			}
			var it = items[player.pos];
			var at = player.pos;
			player.pos++;
			var fs = it.kind == 'move' ? tut.fingers.steps[it.step] : null;
			var turn = function() {
				if (!dlg || dlg.viewer != viewer || player.pos != at + 1) {
					return;
				}
				player.timer = 0;
				refresh();
				var sense = 1;
				if (fs && showHandsOn) {
					viewer.setHands(handPlan(fs, fs.grip, fs.after));
					setMarker(fs);
					handLine.html(handText(fs) + '.');
					sense = senseOf(fs);
				} else {
					if (fs) {
						sense = senseOf(fs);
					}
					viewer.setHands(null);
					viewer.setMarker(null);
					if (!fs) {
						handLine.html('Turning the cube into your solving grip.');
					}
				}
				viewer.move(it.move, (it.kind == 'rot' ? 800 : 620) / speed(), function() {
					if (dlg && dlg.viewer == viewer && player.pos == at + 1) {
						showHandsStatic();
						cb && cb();
					}
				}, sense);
			};
			if (fs && fs.regrips.length && showHandsOn) {
				// show the regrip on its own before the cube turns: the hand lets go, rolls and grips again
				var rg = fs.regrips[0];
				refresh();
				viewer.setMarker(null);
				viewer.setHands(handPlan(fs, fs.before, fs.grip, rg.hand));
				handLine.html('<span class="xcd-rg">REGRIP</span> ' + esc(rg.text.replace(/^Regrip your /, '')));
				viewer.tweenHands(1000 / speed(), turn);
			} else {
				turn();
			}
		}

		function stepBack() {
			clearTimer();
			player.playing = false;
			if (player.pos > 0) {
				player.pos--;
			}
			viewer.setCube(cubes[player.pos]);
			refresh();
			showHandsStatic();
		}

		function play() {
			if (player.pos >= total) {
				jump(0);
			}
			player.playing = true;
			var loop = function() {
				if (!player.playing) {
					return;
				}
				if (player.pos >= total) {
					player.playing = false;
					refresh();
					return;
				}
				stepFwd(function() {
					var wait = (player.pos <= nRot ? 500 : 1500) / speed();
					player.timer = setTimeout(loop, wait);
				});
			};
			loop();
			refresh();
		}

		function pause() {
			clearTimer();
			player.playing = false;
			refresh();
		}

		function onKey(e) {
			if (!root.is(':visible')) {
				// the dialog was dismissed some other way (e.g. Esc)
				closeTutorial();
				return;
			}
			if ($(e.target).is('select, input[type=text], textarea')) {
				return;
			}
			var k = e.which;
			if (k == 39) {
				pause();
				stepFwd();
			} else if (k == 37) {
				stepBack();
			} else if (k == 32) {
				player.playing ? pause() : play();
			} else if (k == 36) {
				jump(0);
			} else if (k == 35) {
				jump(total);
			} else {
				return;
			}
			e.preventDefault();
			return false;
		}

		function onResize() {
			viewer.resize();
		}

		left.children('.xcd-cubewrap').after(now);
		dlg = {
			viewer: viewer,
			close: function() {
				clearTimer();
				player.playing = false;
				viewer.destroy();
				$(document).unbind('keydown', onKey);
				$(window).unbind('resize', onResize);
			}
		};
		$(document).bind('keydown', onKey);
		$(window).bind('resize', onResize);

		kernel.showDialog([root, closeTutorial, undefined, closeTutorial], 'xcross', TOOL_NAME + ' — white cross', function() {
			viewer.resize();
			refresh();
			showHandsStatic();
			root.focus();
		});
	}

	function closeTutorial() {
		if (dlg) {
			var d = dlg;
			dlg = null;
			d.close();
		}
	}

	$(function() {
		kernel.regProp('tools', 'xcFront', 1, 'X-cross trainer: front colour (white on bottom)', ['a', FRONT_KEYS, FRONT_NAMES], 1);
		kernel.regProp('tools', 'xcSpeed', ~5, 'X-cross trainer: animation speed', [1], 1);
		tools.regTool('xcross', TOOL_NAME, execFunc);
		kernel.regListener('xcross', 'property', function(signal, value) {
			if (value[0] == 'xcFront') {
				cache = {};
			}
		}, /^xcFront$/);
	});

	return {
		open: openTutorial
	};
});
