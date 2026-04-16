var r = 0, g = 0, b = 0, s = 0;

setInterval(function() {
	switch(s) {
		case 0:
		case 5: (r >= 247 ? s++ : r += 8); break;
		case 1: (g >= 247 ? s++ : g += 8); break;
		case 2: (r ==   0 ? s++ : r -= 8); break;
		case 3: (b >= 247 ? s++ : b += 8); break;
		case 4: (g ==   0 ? s++ : g -= 8); break;
		case 6: (b ==   0 ? s=1 : b -= 8); break;
	}

	Display.setSolidColor(r, g, b);
}, 250);
