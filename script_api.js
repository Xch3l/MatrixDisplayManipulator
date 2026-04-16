const pixelData = new Uint32Array(16 * 16).fill(0);
const limit = (value, min, max) => Math.max(min, Math.min(max, value));

// Buffered image
const DisplayBuffer = {};
DisplayBuffer.setPixel = (x, y, r, g, b) => {
	if(x < 0 || y < 0 || x >= 16 || y >= 16)
		return;

	r = limit(r, 0, 255);
	g = limit(g, 0, 255);
	b = limit(b, 0, 255);
	pixelData[(y * 16) + x] = (r << 16) | (g << 8) | b;
};

DisplayBuffer.clear = (r, g, b) => {
	pixelData.fill((r << 16) | (g << 8) | b);
};

DisplayBuffer.update = _ => parent.postMessage({type:"updateDisplay", pixelData});

// MatrixDisplay API
const Display = {};

Display.sendCommand = (id, ...data) => parent.postMessage({type:"command", id, data});

Display.setPowerOn = p => Display.sendCommand(0xFF, 0 + (p == 1));
Display.setBrightness = b => Display.sendCommand(0x00, 0x10, limit(b, 0, 100));
Display.setEffectNumber = n => Display.sendCommand(0x0A, 0x01, limit(b, 1, 7));
Display.setEffectPalette = p => Display.sendCommand(0x0A, 0x02, p.length, ...p);
Display.setEffectSpeed = s => Display.sendCommand(0x0A, 0x07, limit(s, 0, 100));
Display.enterDrawingMode = () => Display.sendCommand(0x00, 0x01);
Display.clearDrawing = () => Display.sendCommand(0x00, 0x0D);
Display.reset = () => Display.sendCommand(0x00, 0x15);
Display.setSolidColor = (r, g, b) => {
	r = limit(r, 0, 255);
	g = limit(g, 0, 255);
	b = limit(b, 0, 255);

	Display.sendCommand(0x00, 0x0B); // enter mode
	Display.sendCommand(0x0B, r, g, b);
};

Display.setPixel = (x, y, r, g, b) => {
	x = limit(x, 0, 15);
	y = limit(y, 0, 15);

	r = limit(r, 0, 255);
	g = limit(g, 0, 255);
	b = limit(b, 0, 255);

	Display.sendCommand(0x01, 0x01, 0x00, ((y & 15) << 4) | (x & 15), r, g, b);
};

// Insert the custom script
document.write(`<script type="text/javascript" src="${location.search.match(/script_url=([^&]+)/)[1]}"></script>`);
