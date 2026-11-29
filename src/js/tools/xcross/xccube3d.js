"use strict";

/**
 * X-Cross trainer: a small dependency-free 3D cube on a 2D canvas.
 *
 * It draws the sticker model from xcsolver (so any face / slice / wide move or
 * rotation animates the same way), can dim everything except a set of "focus"
 * pieces, and shows the three hidden faces as mirrored panels behind the cube.
 */
var xccube3d = (function(xc) {

	var DEFAULT_COLORS = {
		'W': '#ffffff', 'Y': '#ffee00', 'G': '#00cc22', 'B': '#1144ff', 'R': '#ee1111', 'O': '#ff8800'
	};
	var PLASTIC = '#111111';
	var DIM = '#4b4b4b';
	var DIM_CENTER_MIX = 0.0;

	function hexToRgb(hex) {
		hex = hex.replace('#', '');
		if (hex.length == 3) {
			hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
		}
		return [parseInt(hex.substring(0, 2), 16), parseInt(hex.substring(2, 4), 16), parseInt(hex.substring(4, 6), 16)];
	}

	function shade(hex, k) {
		var c = hexToRgb(hex);
		return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')';
	}

	function Viewer(canvas, opts) {
		opts = opts || {};
		this.canvas = canvas;
		this.ctx = canvas.getContext('2d');
		this.colors = opts.colors || DEFAULT_COLORS;
		this.cube = new xc.Cube();
		this.yaw0 = opts.yaw === undefined ? -0.58 : opts.yaw;
		this.pitch0 = opts.pitch === undefined ? 0.48 : opts.pitch;
		this.rot = baseRot(this.yaw0, this.pitch0); // model -> view rotation, freely draggable
		this.hands = null;
		this.handT = 1;
		this.handTween = null;
		this.mirror = opts.mirror === undefined ? true : opts.mirror;
		this.labels = !!opts.labels;
		this.focus = null; // {homeKey: true}
		this.marker = null;
		this.anim = null;
		this.raf = 0;
		this.dead = false;
		this.cssSize = 0;
		this.bindDrag();
		this.resize();
	}

	var _ = Viewer.prototype;

	_.resize = function() {
		var rect = this.canvas.getBoundingClientRect();
		var w = Math.round(rect.width) || this.canvas.width;
		var h = Math.round(rect.height) || this.canvas.height;
		var dpr = Math.min(window.devicePixelRatio || 1, 3);
		if (this.canvas.width != w * dpr || this.canvas.height != h * dpr) {
			this.canvas.width = w * dpr;
			this.canvas.height = h * dpr;
		}
		this.w = w * dpr;
		this.h = h * dpr;
		this.requestDraw();
	};

	_.setColors = function(colors) {
		this.colors = colors;
		this.requestDraw();
	};

	/** show this state immediately (cancels any animation) */
	_.setCube = function(cube) {
		this.cancelAnim();
		this.handTween = null;
		this.handT = 1;
		this.cube = cube.clone();
		this.requestDraw();
	};

	/** focus: list of colour sets, e.g. ['WG', 'WGR'] or null to show everything */
	_.setFocus = function(list) {
		if (!list) {
			this.focus = null;
		} else {
			this.focus = {};
			for (var i = 0; i < list.length; i++) {
				var st = this.cube.findPiece(list[i]);
				if (st) {
					this.focus[st[0].home.join(',')] = true;
				}
			}
		}
		this.requestDraw();
	};

	/** marker: {at: [x,y,z], dir: [x,y,z], color, label, half} or null: where a finger pushes */
	_.setMarker = function(marker) {
		this.marker = marker;
		this.requestDraw();
	};

	_.setMirror = function(on) {
		this.mirror = on;
		this.requestDraw();
	};

	_.setLabels = function(on) {
		this.labels = on;
		this.requestDraw();
	};

	_.resetView = function() {
		this.rot = baseRot(this.yaw0, this.pitch0);
		this.requestDraw();
	};

	/** set the default view (also what a double-click returns to) */
	_.setView = function(yaw, pitch) {
		this.yaw0 = yaw;
		this.pitch0 = pitch;
		this.resetView();
	};

	/**
	 * hands on the cube. h = null (no hands) or
	 * {from: {L, R}, to: {L, R}   wrist angles (radians about the left-right axis; 0 = thumb in front)
	 *  lift: 'L' | 'R' | null      hand that lets go while it turns (a regrip)
	 *  flick: {hand, fingers, at, dir} | null   finger push during the move
	 *  active: {hand, fingers} | null           what to colour
	 *  colors: {L, R}}
	 * The pose is interpolated from `from` to `to` by the progress of the running move.
	 */
	_.setHands = function(h) {
		this.hands = h;
		this.handTween = null;
		this.handT = 1;
		this.requestDraw();
	};

	/** play the current hands pose from 0 to 1 without turning the cube (used for regrips) */
	_.tweenHands = function(duration, cb) {
		this.handTween = {
			t0: 0,
			dur: duration,
			cb: cb
		};
		this.handT = 0;
		this.requestDraw();
	};

	_.cancelAnim = function() {
		if (this.anim) {
			var a = this.anim;
			this.anim = null;
			this.cube.move(a.mv);
		}
	};

	_.isAnimating = function() {
		return !!this.anim || !!this.handTween;
	};

	/** animate one move, then call cb */
	_.move = function(moveStr, duration, cb, sense) {
		this.cancelAnim();
		var mv = xc.parseMove(moveStr);
		if (!mv) {
			cb && cb();
			return;
		}
		if (!duration || duration < 20) {
			this.cube.move(mv);
			this.requestDraw();
			cb && cb();
			return;
		}
		this.handTween = null;
		this.handT = 0;
		this.anim = {
			mv: mv,
			t0: 0,
			dur: duration * (mv.pow == 2 ? 1.35 : 1),
			// a half turn can go either way round; follow the hand that makes it
			sense: mv.pow == 2 && sense < 0 ? -1 : 1,
			cb: cb
		};
		this.requestDraw();
	};

	_.destroy = function() {
		this.dead = true;
		this.anim = null;
		this.handTween = null;
		if (this.raf) {
			cancelAnimationFrame(this.raf);
		}
		this.unbindDrag && this.unbindDrag();
	};

	_.requestDraw = function() {
		if (this.raf || this.dead) {
			return;
		}
		var self = this;
		this.raf = requestAnimationFrame(function(ts) {
			self.raf = 0;
			self.frame(ts);
		});
	};

	_.frame = function(ts) {
		var angle = 0;
		var a = this.anim;
		var done = null;
		if (a) {
			if (!a.t0) {
				a.t0 = ts;
			}
			var t = Math.min(1, (ts - a.t0) / a.dur);
			// ease in-out
			var e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
			var total = (a.mv.pow == 3 ? -1 : a.mv.pow) * a.mv.dir * a.sense * Math.PI / 2;
			angle = e * total;
			this.handT = e;
			if (t >= 1) {
				this.anim = null;
				this.cube.move(a.mv);
				done = a.cb;
				a = null;
				angle = 0;
				this.handT = 1;
			}
		} else if (this.handTween) {
			var tw = this.handTween;
			if (!tw.t0) {
				tw.t0 = ts;
			}
			var u = Math.min(1, (ts - tw.t0) / tw.dur);
			this.handT = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
			if (u >= 1) {
				this.handTween = null;
				this.handT = 1;
				done = tw.cb;
			}
		}
		this.draw(a ? a.mv : null, angle);
		if (this.anim || this.handTween) {
			this.requestDraw();
		}
		if (done) {
			done();
		}
	};

	// ---- view orientation ----

	/** the starting view as a rotation matrix (rows): turn by yaw around the vertical, then tilt by pitch */
	function baseRot(yaw, pitch) {
		var cy = Math.cos(yaw);
		var sy = Math.sin(yaw);
		var cp = Math.cos(pitch);
		var sp = Math.sin(pitch);
		return [
			[cy, 0, sy],
			[sp * sy, cp, -sp * cy],
			[-cp * sy, sp, cp * cy]
		];
	}

	/** rotate the view by `ax` around the screen's horizontal axis and `ay` around its vertical axis */
	function turnView(m, ax, ay) {
		var cx = Math.cos(ax);
		var sx = Math.sin(ax);
		var cy = Math.cos(ay);
		var sy = Math.sin(ay);
		var out = [[], [], []];
		for (var j = 0; j < 3; j++) {
			// around the vertical screen axis
			var x = cy * m[0][j] + sy * m[2][j];
			var z = -sy * m[0][j] + cy * m[2][j];
			var y = m[1][j];
			// around the horizontal screen axis
			out[0][j] = x;
			out[1][j] = cx * y - sx * z;
			out[2][j] = sx * y + cx * z;
		}
		// keep the matrix orthonormal over many small drags
		var r0 = norm(out[0]);
		var d = r0[0] * out[1][0] + r0[1] * out[1][1] + r0[2] * out[1][2];
		var r1 = norm([out[1][0] - d * r0[0], out[1][1] - d * r0[1], out[1][2] - d * r0[2]]);
		var r2 = [r0[1] * r1[2] - r0[2] * r1[1], r0[2] * r1[0] - r0[0] * r1[2], r0[0] * r1[1] - r0[1] * r1[0]];
		return [r0, r1, r2];
	}

	function norm(v) {
		var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
		return [v[0] / l, v[1] / l, v[2] / l];
	}

	// ---- hands ----
	// The right hand in its home grip (thumb on the front face, fingers on the
	// back face), palm against the right side. The cube spans -1.5..1.5; the left
	// hand is the mirror image. Other grips are this pose turned around the
	// left-right axis, exactly like the forearm rotates in a wrist turn.
	// Hands are drawn slimmer than life so the stickers stay readable.
	var HAND = {
		palm: [[2.06, 0.98, -0.92], [2.06, 0.72, 0.5], [2.0, -0.3, 0.98], [2.06, -1.18, 0.62], [2.06, -1.2, -0.84]],
		arm: [[2.12, -0.2, -0.05], [2.75, -0.24, -0.05]],
		fingers: {
			// [knuckle, resting fingertip, width]
			'thumb': [[2.0, -0.5, 0.82], [1.02, -0.8, 1.64], 0.4],
			'index': [[2.02, 0.88, -0.8], [1.02, 1.0, -1.64], 0.31],
			'middle': [[2.06, 0.3, -0.88], [1.0, 0.22, -1.64], 0.32],
			'ring': [[2.06, -0.3, -0.88], [1.0, -0.8, -1.64], 0.3],
			'pinky': [[2.02, -0.86, -0.78], [1.18, -1.22, -1.64], 0.26]
		}
	};
	var FINGER_ORDER = ['pinky', 'ring', 'middle', 'index', 'thumb'];
	var SKIN = '#f0c8a4';
	var SKIN_LINE = '#7a4a2e';
	var NAIL = '#fbe9dc';

	function lerp3(a, b, t) {
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
	}

	/** a finger from knuckle to tip that bends around the cube instead of through it */
	function fingerPath(k, tip) {
		var pts = [k];
		var stops = [0.34, 0.7];
		for (var i = 0; i < stops.length; i++) {
			var m = lerp3(k, tip, stops[i]);
			var mx = Math.max(Math.abs(m[0]), Math.abs(m[1]), Math.abs(m[2]));
			var want = 1.86 - 0.1 * i;
			if (mx < want) {
				// push the joint straight out from the cube centre until it clears the surface
				var f = want / (mx || 1);
				m = [m[0] * f, m[1] * f, m[2] * f];
			}
			pts.push(m);
		}
		pts.push(tip);
		return pts;
	}

	/**
	 * world-space shapes of one hand at progress t of the current hand plan.
	 * returns [{kind: 'palm' | 'arm' | 'finger', name, pts, width, active}]
	 */
	function handShapes(side, h, t) {
		var sgn = side == 'R' ? 1 : -1;
		var ang = h.from[side] + (h.to[side] - h.from[side]) * t;
		var lift = h.lift == side ? 0.55 * Math.sin(Math.PI * t) : 0;

		function place(v) {
			var r = rotAxis([v[0], v[1], v[2]], 0, ang);
			return [(r[0] + lift) * sgn, r[1], r[2]];
		}
		var shapes = [];
		var act = h.active && h.active.hand == side ? h.active.fingers : [];
		var wristing = act.indexOf('wrist') != -1;
		shapes.push({ kind: 'arm', name: 'arm', pts: HAND.arm.map(place), width: 1.0, wrist: wristing });
		shapes.push({ kind: 'palm', name: 'palm', pts: HAND.palm.map(place), width: 0.22, wrist: wristing });
		for (var i = 0; i < FINGER_ORDER.length; i++) {
			var name = FINGER_ORDER[i];
			var def = HAND.fingers[name];
			var knuckle = place(def[0]);
			var rest = place(def[1]);
			var tip = rest;
			var fl = h.flick && h.flick.hand == side ? h.flick : null;
			var fi = fl ? fl.fingers.indexOf(name) : -1;
			if (fi != -1 && t < 1) {
				// reach for the contact point, push along with the layer, then let go
				var n = fl.fingers.length;
				var u = Math.max(0, Math.min(1, t * n - fi));
				var c0 = [fl.at[0] - fl.dir[0] * 0.3, fl.at[1] - fl.dir[1] * 0.3, fl.at[2] - fl.dir[2] * 0.3];
				var c1 = [fl.at[0] + fl.dir[0] * 0.95, fl.at[1] + fl.dir[1] * 0.95, fl.at[2] + fl.dir[2] * 0.95];
				// keep the fingertip just off the surface it pushes on
				for (var k = 0; k < 3; k++) {
					if (Math.abs(fl.at[k]) > 1.4) {
						c0[k] = c1[k] = fl.at[k] * 1.11;
					}
				}
				if (u < 0.22) {
					tip = lerp3(rest, c0, u / 0.22);
				} else if (u < 0.72) {
					tip = lerp3(c0, c1, (u - 0.22) / 0.5);
				} else {
					tip = lerp3(c1, rest, (u - 0.72) / 0.28);
				}
			} else if (fi != -1) {
				// resting after the move: keep the finger at the spot it works from
				tip = lerp3(rest, [fl.at[0] * (Math.abs(fl.at[0]) > 1.4 ? 1.11 : 1), fl.at[1] * (Math.abs(fl.at[1]) > 1.4 ? 1.11 : 1), fl.at[2] * (Math.abs(fl.at[2]) > 1.4 ? 1.11 : 1)], 0.85);
			}
			shapes.push({
				kind: 'finger',
				name: name,
				pts: fingerPath(knuckle, tip),
				width: def[2],
				active: act.indexOf(name) != -1,
				wrist: wristing
			});
		}
		return shapes;
	}

	// ---- drawing ----

	/** rotate v around axis by angle; positive angle = clockwise seen from +axis (like xc.rot) */
	function rotAxis(v, axis, angle) {
		var a = (axis + 1) % 3;
		var b = (axis + 2) % 3;
		var c = Math.cos(angle);
		var s = Math.sin(angle);
		var r = [v[0], v[1], v[2]];
		r[a] = c * v[a] + s * v[b];
		r[b] = -s * v[a] + c * v[b];
		return r;
	}

	_.draw = function(mv, angle) {
		var ctx = this.ctx;
		var W = this.w;
		var H = this.h;
		ctx.clearRect(0, 0, W, H);
		if (!W || !H) {
			return;
		}
		var M = this.rot;
		var DIST = 11;
		var size = Math.min(W, H);
		var scale = size * (this.mirror ? 1.3 : 1.95);
		var ox = W / 2;
		var oy = H / 2 - (this.mirror ? size * 0.035 : -size * 0.01);

		// model -> view (camera looks down -z, sits at +z)
		function view(v) {
			return [
				M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
				M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
				M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]
			];
		}

		function proj(v) {
			var k = scale / (DIST - v[2]);
			return [ox + v[0] * k, oy - v[1] * k];
		}
		// camera position in model space
		var cam;
		cam = solveCam(view, DIST);

		var st = this.cube.st;
		var self = this;

		function turning(p) {
			return mv && xc.inLayers(mv, p);
		}

		function place(v, isTurning) {
			return isTurning ? rotAxis(v, mv.axis, angle) : v;
		}

		function colorOf(s) {
			var isCenter = Math.abs(s.home[0]) + Math.abs(s.home[1]) + Math.abs(s.home[2]) == 1;
			if (self.focus && !isCenter && !self.focus[s.home.join(',')]) {
				return DIM;
			}
			return self.colors[s.c];
		}

		function isFocus(s) {
			return self.focus && self.focus[s.home.join(',')];
		}

		// a face quad of a cubie: centre c, normal n, half size hs, in model space
		function quad(c, n, hs, isTurning, round) {
			var ax = n[0] != 0 ? 0 : n[1] != 0 ? 1 : 2;
			var a = (ax + 1) % 3;
			var b = (ax + 2) % 3;
			var pts = [];
			var corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
			if (!round) {
				for (var i = 0; i < 4; i++) {
					var v = [c[0], c[1], c[2]];
					v[a] += corners[i][0] * hs;
					v[b] += corners[i][1] * hs;
					pts.push(proj(view(place(v, isTurning))));
				}
				return pts;
			}
			var r = hs * 0.28;
			for (var i = 0; i < 4; i++) {
				var cx = corners[i][0] * (hs - r);
				var cyy = corners[i][1] * (hs - r);
				var a0 = Math.PI / 2 * i;
				for (var k = 0; k <= 3; k++) {
					var t = a0 + Math.PI / 2 * k / 3;
					var v = [c[0], c[1], c[2]];
					v[a] += cx + r * Math.cos(t);
					v[b] += cyy + r * Math.sin(t);
					pts.push(proj(view(place(v, isTurning))));
				}
			}
			return pts;
		}

		function fillPoly(pts, fill, stroke, lw) {
			ctx.beginPath();
			ctx.moveTo(pts[0][0], pts[0][1]);
			for (var i = 1; i < pts.length; i++) {
				ctx.lineTo(pts[i][0], pts[i][1]);
			}
			ctx.closePath();
			if (fill) {
				ctx.fillStyle = fill;
				ctx.fill();
			}
			if (stroke) {
				ctx.strokeStyle = stroke;
				ctx.lineWidth = lw;
				ctx.lineJoin = 'round';
				ctx.stroke();
			}
		}

		// light: brighter on faces turned towards the viewer / the top
		function lightOf(n, isTurning) {
			var vn = view(place(n, isTurning));
			var k = 0.72 + 0.2 * Math.max(0, vn[2]) + 0.12 * Math.max(0, vn[1]);
			return Math.min(1, k);
		}

		// --- mirrored panels for faces pointing away from the camera ---
		if (this.mirror) {
			var MD = 2.3; // distance of the mirror panel from the face
			for (var i = 0; i < 54; i++) {
				var s = st[i];
				var isT = turning(s.p);
				var n = place(s.n, isT);
				var vn = view(n);
				// facing away from the viewer?
				var away = -vn[2];
				if (away < 0.12) {
					continue;
				}
				var c = [s.p[0] + s.n[0] * (0.5 + MD), s.p[1] + s.n[1] * (0.5 + MD), s.p[2] + s.n[2] * (0.5 + MD)];
				var pts = quad(c, s.n, 0.42, isT, true);
				ctx.globalAlpha = Math.min(1, (away - 0.12) * 4) * (self.focus && colorOf(s) == DIM ? 0.28 : 0.95);
				fillPoly(pts, colorOf(s), 'rgba(0,0,0,0.55)', Math.max(1, size * 0.004));
				if (isFocus(s)) {
					fillPoly(pts, null, '#000', Math.max(1.5, size * 0.008));
				}
			}
			ctx.globalAlpha = 1;
		}

		// --- hands: parts on the far side first, the rest after the cube ---
		var handFront = [];
		var handBack = [];
		if (this.hands) {
			var hs = this.hands;
			var sides = ['L', 'R'];
			for (var si = 0; si < 2; si++) {
				var shapes = handShapes(sides[si], hs, this.handT);
				for (var k = 0; k < shapes.length; k++) {
					var sh = shapes[k];
					sh.side = sides[si];
					sh.color = hs.colors[sides[si]];
					sh.v = sh.pts.map(view);
					var zsum = 0;
					for (var q = 0; q < sh.v.length; q++) {
						zsum += sh.v[q][2];
					}
					sh.z = zsum / sh.v.length;
					sh.p2 = sh.v.map(proj);
					sh.px = sh.width * scale / (DIST - sh.z);
					(sh.z > 0.05 ? handFront : handBack).push(sh);
				}
			}
			var byDepth = function(a, b) { return a.z - b.z; };
			handFront.sort(byDepth);
			handBack.sort(byDepth);
		}

		function pathOf(p2, closed) {
			ctx.beginPath();
			ctx.moveTo(p2[0][0], p2[0][1]);
			for (var i = 1; i < p2.length; i++) {
				ctx.lineTo(p2[i][0], p2[i][1]);
			}
			if (closed) {
				ctx.closePath();
			}
		}

		// Hands are drawn light so the stickers stay readable; the finger that makes
		// the move is solid and in its hand's colour. ghost: a part hidden behind the
		// cube, redrawn faintly on top so it can still be followed.
		function drawHandShape(sh, ghost, front) {
			var line = Math.max(1, size * 0.0038);
			var edge = sh.wrist ? sh.color : SKIN_LINE;
			ctx.lineJoin = 'round';
			ctx.lineCap = 'round';
			ctx.setLineDash([]);
			if (sh.kind == 'palm') {
				pathOf(sh.p2, true);
				ctx.globalAlpha = ghost ? 0.1 : front ? 0.22 : 0.8;
				ctx.fillStyle = SKIN;
				ctx.fill();
				ctx.lineWidth = sh.px;
				ctx.strokeStyle = SKIN;
				ctx.stroke();
				ctx.globalAlpha = ghost ? 0.22 : 0.85;
				ctx.lineWidth = line * (sh.wrist ? 2.6 : 1.4);
				ctx.strokeStyle = edge;
				ctx.stroke();
				ctx.globalAlpha = 1;
				return;
			}
			if (sh.kind == 'arm') {
				// a short cuff: two lines that fade out away from the hand
				var ax = sh.p2[1][0] - sh.p2[0][0];
				var ay = sh.p2[1][1] - sh.p2[0][1];
				var al = Math.sqrt(ax * ax + ay * ay) || 1;
				var nx = -ay / al * sh.px / 2;
				var ny = ax / al * sh.px / 2;
				var g = ctx.createLinearGradient(sh.p2[0][0], sh.p2[0][1], sh.p2[1][0], sh.p2[1][1]);
				var c = sh.wrist ? sh.color : SKIN_LINE;
				g.addColorStop(0, c);
				g.addColorStop(1, 'rgba(122,74,46,0)');
				ctx.globalAlpha = ghost ? 0.2 : 0.8;
				ctx.strokeStyle = g;
				ctx.lineWidth = line * (sh.wrist ? 2.6 : 1.4);
				for (var sd = -1; sd <= 1; sd += 2) {
					ctx.beginPath();
					ctx.moveTo(sh.p2[0][0] + nx * sd, sh.p2[0][1] + ny * sd);
					ctx.lineTo(sh.p2[1][0] + nx * sd, sh.p2[1][1] + ny * sd);
					ctx.stroke();
				}
				ctx.globalAlpha = 1;
				return;
			}
			var n = sh.p2.length;
			pathOf(sh.p2, false);
			if (sh.active) {
				ctx.globalAlpha = ghost ? 0.85 : 1;
				ctx.lineWidth = sh.px + line * 3.2;
				ctx.strokeStyle = ghost ? '#fff' : '#000';
				ctx.stroke();
				ctx.lineWidth = sh.px;
				ctx.strokeStyle = sh.color;
				ctx.stroke();
			} else {
				ctx.globalAlpha = ghost ? 0.2 : front ? 0.9 : 0.9;
				ctx.lineWidth = sh.px + line * (sh.wrist ? 3.6 : 2);
				ctx.strokeStyle = edge;
				ctx.stroke();
				ctx.globalAlpha = ghost ? 0.14 : front ? 0.78 : 0.9;
				ctx.lineWidth = sh.px;
				ctx.strokeStyle = SKIN;
				ctx.stroke();
			}
			if (!ghost || sh.active) {
				// knuckle creases
				ctx.globalAlpha = 0.5;
				ctx.strokeStyle = sh.active ? '#fff' : SKIN_LINE;
				ctx.lineWidth = Math.max(1, line * 0.8);
				for (var j = 1; j < n - 1; j++) {
					var dx = sh.p2[j + 1][0] - sh.p2[j - 1][0];
					var dy = sh.p2[j + 1][1] - sh.p2[j - 1][1];
					var dl = Math.sqrt(dx * dx + dy * dy) || 1;
					var hw = sh.px * 0.3;
					ctx.beginPath();
					ctx.moveTo(sh.p2[j][0] - dy / dl * hw, sh.p2[j][1] + dx / dl * hw);
					ctx.lineTo(sh.p2[j][0] + dy / dl * hw, sh.p2[j][1] - dx / dl * hw);
					ctx.stroke();
				}
			}
			if (front && !ghost) {
				// fingernail on the last joint (a finger in front of the cube shows its back)
				var a2 = sh.p2[n - 2];
				var b2 = sh.p2[n - 1];
				ctx.globalAlpha = 0.95;
				ctx.strokeStyle = sh.active ? '#fff' : NAIL;
				ctx.lineWidth = sh.px * 0.5;
				ctx.beginPath();
				ctx.moveTo(a2[0] + (b2[0] - a2[0]) * 0.5, a2[1] + (b2[1] - a2[1]) * 0.5);
				ctx.lineTo(a2[0] + (b2[0] - a2[0]) * 0.92, a2[1] + (b2[1] - a2[1]) * 0.92);
				ctx.stroke();
			}
			ctx.globalAlpha = 1;
		}
		for (var i = 0; i < handBack.length; i++) {
			drawHandShape(handBack[i], false, false);
		}

		// --- cubies ---
		var cubies = {};
		for (var i = 0; i < 54; i++) {
			var s = st[i];
			var key = s.p.join(',');
			if (!cubies[key]) {
				cubies[key] = {
					p: s.p,
					st: []
				};
			}
			cubies[key].st.push(s);
		}
		var list = [];
		for (var key in cubies) {
			var cb = cubies[key];
			cb.turning = turning(cb.p);
			var c = place(cb.p, cb.turning);
			var dx = c[0] - cam[0];
			var dy = c[1] - cam[1];
			var dz = c[2] - cam[2];
			cb.dist = dx * dx + dy * dy + dz * dz;
			// slab order along the turning axis: slabs further from the camera first
			cb.slab = mv ? Math.abs(cb.p[mv.axis] - cam[mv.axis]) : 0;
			list.push(cb);
		}
		list.sort(function(a, b) {
			return (b.slab - a.slab) || (b.dist - a.dist);
		});

		var N = xc.NORMALS;
		for (var i = 0; i < list.length; i++) {
			var cb = list[i];
			for (var f = 0; f < 6; f++) {
				var n = N[f];
				var fc = [cb.p[0] + n[0] * 0.5, cb.p[1] + n[1] * 0.5, cb.p[2] + n[2] * 0.5];
				// visible if the face normal points towards the camera
				var wc = place(fc, cb.turning);
				var wn = place(n, cb.turning);
				var dot = wn[0] * (cam[0] - wc[0]) + wn[1] * (cam[1] - wc[1]) + wn[2] * (cam[2] - wc[2]);
				if (dot <= 0) {
					continue;
				}
				var body = quad(fc, n, 0.5, cb.turning, false);
				fillPoly(body, PLASTIC, PLASTIC, 1);
				for (var k = 0; k < cb.st.length; k++) {
					var s = cb.st[k];
					if (s.n[0] == n[0] && s.n[1] == n[1] && s.n[2] == n[2]) {
						var col = colorOf(s);
						var pts = quad(fc, n, 0.43, cb.turning, true);
						fillPoly(pts, shade(col, col == DIM ? 1 : lightOf(n, cb.turning)));
						if (isFocus(s)) {
							fillPoly(pts, null, 'rgba(0,0,0,0.9)', Math.max(1.5, size * 0.011));
							fillPoly(pts, null, 'rgba(255,255,255,0.95)', Math.max(1, size * 0.005));
						}
					}
				}
			}
		}

		// --- hands: show the hidden parts through the cube, then the parts in front ---
		for (var i = 0; i < handBack.length; i++) {
			if (!handBack[i].active) {
				drawHandShape(handBack[i], true, false);
			}
		}
		for (var i = 0; i < handFront.length; i++) {
			if (!handFront[i].active) {
				drawHandShape(handFront[i], false, true);
			}
		}
		for (var i = 0; i < handBack.length; i++) {
			if (handBack[i].active) {
				drawHandShape(handBack[i], true, false);
			}
		}
		for (var i = 0; i < handFront.length; i++) {
			if (handFront[i].active) {
				drawHandShape(handFront[i], false, true);
			}
		}

		// --- finger contact arrow (fixed to the solver's grip) ---
		if (this.marker) {
			var mk = this.marker;
			var a0 = [mk.at[0] - mk.dir[0] * 0.55, mk.at[1] - mk.dir[1] * 0.55, mk.at[2] - mk.dir[2] * 0.55];
			var a1 = [mk.at[0] + mk.dir[0] * 0.75, mk.at[1] + mk.dir[1] * 0.75, mk.at[2] + mk.dir[2] * 0.75];
			var p0 = proj(view(a0));
			var p1 = proj(view(a1));
			// is the touched face turned away from the viewer?
			var fn = [0, 0, 0];
			for (var k = 0; k < 3; k++) {
				if (Math.abs(mk.at[k]) > 1.4) {
					fn[k] = mk.at[k] > 0 ? 1 : -1;
				}
			}
			var hidden = fn[0] * cam[0] + fn[1] * cam[1] + fn[2] * cam[2] < 1.5;
			var lw = Math.max(3, size * 0.022);
			var dx = p1[0] - p0[0];
			var dy = p1[1] - p0[1];
			var dl = Math.sqrt(dx * dx + dy * dy) || 1;
			var ux = dx / dl;
			var uy = dy / dl;
			var head = lw * 2.4;
			var drawArrow = function(color, width) {
				ctx.strokeStyle = color;
				ctx.fillStyle = color;
				ctx.lineWidth = width;
				ctx.lineCap = 'round';
				ctx.setLineDash(hidden ? [width * 1.2, width * 1.6] : []);
				ctx.beginPath();
				ctx.moveTo(p0[0], p0[1]);
				ctx.lineTo(p1[0] - ux * head * 0.6, p1[1] - uy * head * 0.6);
				ctx.stroke();
				ctx.setLineDash([]);
				var heads = mk.half ? 2 : 1;
				for (var h = 0; h < heads; h++) {
					var hx = p1[0] - ux * head * 0.9 * h;
					var hy = p1[1] - uy * head * 0.9 * h;
					var grow = (width - lw) * 0.7;
					ctx.beginPath();
					ctx.moveTo(hx + ux * grow, hy + uy * grow);
					ctx.lineTo(hx - ux * head - uy * (head * 0.62 + grow), hy - uy * head + ux * (head * 0.62 + grow));
					ctx.lineTo(hx - ux * head + uy * (head * 0.62 + grow), hy - uy * head - ux * (head * 0.62 + grow));
					ctx.closePath();
					ctx.fill();
				}
				// fingertip dot where the finger starts
				ctx.beginPath();
				ctx.arc(p0[0], p0[1], width * 0.95, 0, Math.PI * 2);
				ctx.fill();
			};
			drawArrow('rgba(255,255,255,0.95)', lw + Math.max(3, size * 0.012));
			drawArrow(mk.color, lw);
			if (mk.label) {
				ctx.font = 'bold ' + Math.round(size * 0.048) + 'px Arial, sans-serif';
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				var lx = p0[0] - ux * size * 0.02;
				var ly = p0[1] - uy * size * 0.02 - size * 0.055;
				var tw = ctx.measureText(mk.label).width + size * 0.03;
				lx = Math.max(tw / 2 + 2, Math.min(W - tw / 2 - 2, lx));
				ly = Math.max(size * 0.04, ly);
				ctx.fillStyle = mk.color;
				var th = size * 0.065;
				ctx.beginPath();
				if (ctx.roundRect) {
					ctx.roundRect(lx - tw / 2, ly - th / 2, tw, th, th / 2);
				} else {
					ctx.rect(lx - tw / 2, ly - th / 2, tw, th);
				}
				ctx.fill();
				ctx.fillStyle = '#fff';
				ctx.fillText(mk.label, lx, ly);
			}
		}

		// --- face letters (fixed to the solver's grip, not to the pieces) ---
		if (this.labels && !(mv && mv.layers.length == 3)) {
			ctx.font = 'bold ' + Math.round(size * 0.075) + 'px Arial, sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			for (var f = 0; f < 6; f++) {
				var n = N[f];
				var dot = n[0] * cam[0] + n[1] * cam[1] + n[2] * cam[2];
				if (dot <= 1.5) {
					continue;
				}
				var pt = proj(view([n[0] * 1.52, n[1] * 1.52, n[2] * 1.52]));
				ctx.lineWidth = Math.max(2, size * 0.012);
				ctx.strokeStyle = 'rgba(255,255,255,0.85)';
				ctx.strokeText(xc.FACES[f], pt[0], pt[1]);
				ctx.fillStyle = 'rgba(0,0,0,0.8)';
				ctx.fillText(xc.FACES[f], pt[0], pt[1]);
			}
		}
	};

	/** camera position in model space: the point that view() maps to (0, 0, DIST) */
	function solveCam(view, DIST) {
		// view is a rotation, so its inverse is its transpose: build it from the basis images
		var ex = view([1, 0, 0]);
		var ey = view([0, 1, 0]);
		var ez = view([0, 0, 1]);
		return [ex[2] * DIST, ey[2] * DIST, ez[2] * DIST];
	}

	// ---- drag to orbit ----

	_.bindDrag = function() {
		var self = this;
		var cv = this.canvas;
		var last = null;

		function pt(e) {
			var t = e.touches ? e.touches[0] : e;
			return [t.clientX, t.clientY];
		}

		function down(e) {
			last = pt(e);
			e.preventDefault();
			e.stopPropagation();
		}

		function move(e) {
			if (!last) {
				return;
			}
			var p = pt(e);
			// trackball: any orientation can be reached, there is no tilt limit
			self.rot = turnView(self.rot, (p[1] - last[1]) * 0.012, (p[0] - last[0]) * 0.012);
			last = p;
			self.requestDraw();
			e.preventDefault();
		}

		function up() {
			last = null;
		}

		function dbl() {
			self.resetView();
		}
		cv.addEventListener('mousedown', down);
		cv.addEventListener('touchstart', down, { passive: false });
		window.addEventListener('mousemove', move);
		cv.addEventListener('touchmove', move, { passive: false });
		window.addEventListener('mouseup', up);
		cv.addEventListener('touchend', up);
		cv.addEventListener('dblclick', dbl);
		this.unbindDrag = function() {
			window.removeEventListener('mousemove', move);
			window.removeEventListener('mouseup', up);
		};
	};

	return {
		Viewer: Viewer,
		DEFAULT_COLORS: DEFAULT_COLORS
	};
})(xcsolver);
