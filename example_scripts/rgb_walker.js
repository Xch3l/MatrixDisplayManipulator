const rand = x => Math.floor(Math.random() * x);
var x = rand(16), y = rand(16);
var wdir = rand(4);
var wstep = 4 + rand(10);

var kr = 255, kg = 0, kb = 0;
var kstep = 0;

function step() {
	switch(kstep) {
		case 5:
		case 0: (kr == 255 ? kstep++ : kr++); break;
		case 1: (kg == 255 ? kstep++ : kg++); break;
		case 2: (kr ==   0 ? kstep++ : kr--); break;
		case 3: (kb == 255 ? kstep++ : kb++); break;
		case 4: (kg ==   0 ? kstep++ : kg--); break;
		case 6: (kb == 255 ? kstep=0 : kb--); break;
	}

	switch(wdir & 3) {
		case 0: y = (y == 0 ? 15 : y - 1); break; // ^
		case 1: x = (x == 0 ? 15 : x - 1); break; // <-
		case 2: y = (y == 15 ? 0 : y + 1); break; // v
		case 3: x = (x == 15 ? 0 : x + 1); break; // ->
	}

	if(wstep == 0) {
		wdir += Math.random() > 0.5 ? 1 : -1;
		wstep = 4 + rand(10);
	} else
		wstep--;

	Display.setPixel(x, y, kr, kg, kb);
}

Display.enterDrawingMode();
Display.clearDrawing();
Display.setPixel(x, y, kr, kg, kb);
setInterval(step, 500);
