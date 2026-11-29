"use strict";

// The scramble menu is built from the loaded language file. Only the English
// file lists the X-cross bank, so add it for every other language here (this
// runs before the menu is created).
(function() {
	if (typeof scrdata == 'undefined') {
		return;
	}
	for (var i = 0; i < scrdata.length; i++) {
		var grp = scrdata[i][1];
		if (!grp || typeof grp == 'string') {
			continue;
		}
		var at = -1;
		var has = false;
		for (var j = 0; j < grp.length; j++) {
			if (grp[j][1] == 'xcbank') {
				has = true;
			} else if (grp[j][1] == 'easyxc') {
				at = j;
			}
		}
		if (at != -1 && !has) {
			grp.splice(at + 1, 0, ['X-cross bank (10,000)', 'xcbank', 8]);
		}
	}
})();
