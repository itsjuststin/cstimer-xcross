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
		this.yaw = this.yaw0;
		this.pitch = this.pitch0;
		this.mirror = opts.mirror === undefined ? true : opts.mirror;
		this.labels = !!opts.labels;
		this.focus = null; // {homeKey: true}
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

	_.setMirror = function(on) {
		this.mirror = on;
		this.requestDraw();
	};

	_.setLabels = function(on) {
		this.labels = on;
		this.requestDraw();
	};

	_.resetView = function() {
		this.yaw = this.yaw0;
		this.pitch = this.pitch0;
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
		return !!this.anim;
	};

	/** animate one move, then call cb */
	_.move = function(moveStr, duration, cb) {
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
		this.anim = {
			mv: mv,
			t0: 0,
			dur: duration * (mv.pow == 2 ? 1.35 : 1),
			cb: cb
		};
		this.requestDraw();
	};

	_.destroy = function() {
		this.dead = true;
		this.anim = null;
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
			var total = (a.mv.pow == 3 ? -1 : a.mv.pow) * a.mv.dir * Math.PI / 2;
			angle = e * total;
			if (t >= 1) {
				this.anim = null;
				this.cube.move(a.mv);
				done = a.cb;
				a = null;
				angle = 0;
			}
		}
		this.draw(a ? a.mv : null, angle);
		if (this.anim) {
			this.requestDraw();
		}
		if (done) {
			done();
		}
	};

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
		var cy = Math.cos(this.yaw);
		var sy = Math.sin(this.yaw);
		var cp = Math.cos(this.pitch);
		var sp = Math.sin(this.pitch);
		var DIST = 11;
		var size = Math.min(W, H);
		var scale = size * (this.mirror ? 1.3 : 1.95);
		var ox = W / 2;
		var oy = H / 2 - (this.mirror ? size * 0.035 : -size * 0.01);

		// model -> view (camera looks down -z, sits at +z)
		function view(v) {
			var x = cy * v[0] + sy * v[2];
			var z = -sy * v[0] + cy * v[2];
			var y = cp * v[1] - sp * z;
			z = sp * v[1] + cp * z;
			return [x, y, z];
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
			self.yaw += (p[0] - last[0]) * 0.012;
			self.pitch += (p[1] - last[1]) * 0.012;
			self.pitch = Math.max(-1.35, Math.min(1.35, self.pitch));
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
