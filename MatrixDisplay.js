const DefaultEffectData = [
	// 1 - Color scroll
	{speed:50, palette:[0xFF0000, 0xFFA500, 0xFFFF00, 0x008000, 0xEE82EE, 0x4B0082, 0x0000FF]},

	// 2 - Confetti
	{speed:75, palette:[0xFF0000, 0x00FF00, 0x0000FF, 0x00FFFF, 0xFF00FF, 0xFFFF00]},

	// 3 - Snow
	{speed:50, palette:[0xFF0000, 0x00FF00, 0x0000FF, 0xFF00FF]},

	// 4 - Color bands
	{speed:50, palette:[0x800080, 0x808000, 0x008080]},

	// 5 - Barber pole
	{speed:80, palette:[0xFF0000, 0xFFFFFF]},

	// 6 - Hazard
	{speed:10, palette:[0xFF8000]},

	// 7 - Randomness
	{speed: 1, palette:[0xFF0000, 0x00FF00, 0x0000FF]}
];

function limit(value, min, max) {
	return Math.max(min, Math.min(max, value));
}

export default class MatrixDisplay extends EventTarget {
	static MODE_MUSICRESPONSE = 0;
	static MODE_EFFECT = 1;
	static MODE_DRAWING = 2;
	static MODE_SOLIDCOLOR = 3;
	static MODE_IMAGE = 4;

	commandQueue = Promise.resolve();

	constructor() {
		super();
		this.bluetoothDevice = null;
		this.writePort = null;

		this.pixelData = new Array(12).fill().map(x => new Uint32Array(16 * 16).fill(0));
	}

	async connect(bluetoothDevice) {
		if(this.bluetoothDevice != null)
			throw new Error(`Already connected to "${this.name}".`);

		bluetoothDevice.ongattserverdisconnected = _ => {
			const name = this.name || bluetoothDevice.name || bluetoothDevice.id;
			this.writePort = null;
			this.bluetoothDevice = null;
			this.dispatchEvent(new CustomEvent("disconnect", {detail:{name, connectionLost:true}}));
		};

		if(!bluetoothDevice.gatt.connected)
			await bluetoothDevice.gatt.connect();

		// Get write port
		const port = await (await bluetoothDevice.gatt.getPrimaryService(0xFFD0)).getCharacteristic(0xFFD1);

		// Assume success!
		this.name = bluetoothDevice.name || bluetoothDevice.id;
		this.writePort = port;
		this.bluetoothDevice = bluetoothDevice;

		// Initialize
		this.currentMode = MatrixDisplay.MODE_MUSICRESPONSE;
		this.setPowerOn(true);
		this.sendCommand(0x00, [0x15]);
		this.setBrightness(100);
		this.currentEffect = -1;
		this.effectData = new Array(DefaultEffectData.length).fill().map((x, i) => Object.assign({}, DefaultEffectData[i]));

		this.dispatchEvent(new CustomEvent("connect", {detail:{}}));

		return this;
	}

	async disconnect() {
		if(!this.bluetoothDevice)
			throw new Error("Disconnected already!");

		this.bluetoothDevice.ongattserverdisconnected = null;
		await this.bluetoothDevice.gatt.disconnect();
		this.writePort = null;
		this.bluetoothDevice = null;
		this.dispatchEvent(new CustomEvent("disconnect", {detail:{name:this.name, connectionLost:false}}));
	}

	sendCommand(id, data) {
		if(this.bluetoothDevice == null)
			throw new Error("Not connected");

		const dataLength = data?.length || 0;
		const buf = new DataView(new ArrayBuffer(4 + dataLength));
		buf.setUint8(0, 0xBC); // header
		buf.setUint8(1, id); // command id

		// Copy data bytes and update checksum
		var sum = id;
		for(var i = 0; i < dataLength; i++) {
			const x = data[i];
			sum += x;
			buf.setUint8(2 + i, x);
		}

		// Write checksum byte and command trailer
		buf.setUint8(2 + dataLength, sum);
		buf.setUint8(3 + dataLength, 0x55);

		this.commandQueue = this.commandQueue.then(_ => {
			return this.writePort.writeValueWithoutResponse(buf);
		});
	}

	delayCommand(ms) {
		this.commandQueue = this.commandQueue.then(_ => {
			return new Promise(r => setTimeout(r, ms));
		});
	}

	////////////////////////////////////////////////////////////////

	setPowerOn(on) {
		this.sendCommand(0xFF, [this.powerState = !!on]);
	}

	setBrightness(level) {
		this.brightness = limit(level, 0, 100);
		this.sendCommand(0x00, [0x10, this.brightness]);
	}

	setEffectNumber(index) {
		this.currentMode = MatrixDisplay.MODE_EFFECT;
		this.currentEffect = limit(index, 0, 6);
		this.sendCommand(0x0A, [0x01, this.currentEffect + 1]);
	}

	setEffectPalette(palette) {
		if(this.currentMode != MatrixDisplay.MODE_EFFECT) return; // ignored anyways so don't bother
		if(palette.length == 0 || this.currentEffect == -1) return; // stop if no effect set
		const eff = this.effectData[this.currentEffect];
		const data = [0x02, palette.length];

		palette.forEach((p, i) => {
			eff.palette[i] = p;
			data.push(p >>> 16, p >>> 8, p);
		});

		this.sendCommand(0x0A, data);
	}

	setEffectSpeed(speed) {
		if(this.currentMode != MatrixDisplay.MODE_EFFECT) return; // ignored anyways so don't bother
		if(this.currentEffect == -1) return; // stop if no effect set
		this.effectData[this.currentEffect].speed = speed;
		this.sendCommand(0x0A, [0x07, speed]);
	}

	enterDrawingMode() {
		this.currentMode = MatrixDisplay.MODE_DRAWING;
		this.sendCommand(0x00, [0x01]);
	}

	clearDrawing() {
		if(this.currentMode != MatrixDisplay.MODE_DRAWING) return;
		this.pixelData[0].fill(0);
		this.sendCommand(0x00, [0x0D]);
	}

	setSolidColor(r, g, b) {
		if(this.currentMode != MatrixDisplay.MODE_SOLIDCOLOR) {
			this.currentMode = MatrixDisplay.MODE_SOLIDCOLOR;
			this.sendCommand(0x00, [0x0B]);
		}

		this.sendCommand(0x0B, [r, g, b]);
	}

	setPixel(x, y, r, g, b) {
		if(x < 0 || y < 0 || x >= 16 || y >= 16)
			return; // do nothing

		r &= 255; g &= 255; b &= 255;
		this.pixelData[0][(y * 16) + x] = (r << 16) | (g << 8) | b;

		if(this.currentMode == MatrixDisplay.MODE_DRAWING)
			this.sendCommand(0x01, [0x01, 0x00, (y << 4) | x, r, g, b]);
	}

	sendImage() {
		this.currentMode = MatrixDisplay.MODE_IMAGE;

		const img = this.pixelData[0];
		const rgbdata = new Uint8Array(16 * 16 * 3);
		var rgbpos = 0;

		for(var i = 0; i < img.length; i++) {
			const k = img[i];
			rgbdata[rgbpos++] = k >>> 16;
			rgbdata[rgbpos++] = k >>> 8;
			rgbdata[rgbpos++] = k;
		}

		this.sendCommand(0x0F, [0xF1, 0x08]);

		rgbpos = 0;
		for(var i = 0; i < 8; i++) {
			const packet = new Array(97);
			packet[0] = 1 + i;

			for(var j = 0; j < 96; j++)
				packet[1 + j] = rgbdata[rgbpos++];

			this.sendCommand(0x0F, packet);
		}

		this.sendCommand(0x0F, [0xF2, 0x08]);
		this.delayCommand(500); // at least half a sec for the thing to catch up
	}
}
