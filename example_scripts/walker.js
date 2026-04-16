const rand = x => Math.floor(Math.random() * x);
var x = rand(16), y = rand(16);
var wdir = rand(4);
var wstep = 4 + rand(10);

function step() {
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

	Display.setPixel(x, y, 255, 255, 255);
}

Display.enterDrawingMode();
Display.clearDrawing();
Display.setPixel(x, y, 255, 255, 255);
setInterval(step, 500);
