import MatrixDisplay from "./MatrixDisplay.js";

function createElement(tag, attrs, parent) {
	tag = document.createElement(tag);

	if(attrs) {
		if(attrs.dataset) {
			Object.assign(tag.dataset, attrs.dataset);
			delete attrs.dataset;
		}

		if(attrs.style) {
			Object.assign(tag.style, attrs.style);
			delete attrs.style;
		}

		if(attrs.events) {
			Object.getOwnPropertyNames(attrs.events).forEach(ev => tag.addEventListener(ev, attrs.events[ev].bind(tag)));
			delete attrs.events;
		}

		Object.assign(tag, attrs);
	}

	if(parent)
		parent.appendChild(tag);

	return tag;
}

function createDialog(title) {
	const dialog = createElement("dialog", {}, document.body);
	const form = createElement("form", {className:"dialog-form", method:"dialog"}, dialog);

	const titlebar = createElement("div", {className:"title"}, form);
	const lblTitle = createElement("span", {textContent:title}, titlebar);
	const btnClose = createElement("button", {className:"fa close-btn", textContent:"\uF00D", type:"button"}, titlebar);
	const content = createElement("section", {className:"content"}, form);
	const buttonBar = createElement("div", {className:"buttons"}, form);
	const buttonList = [];

	const obj = {dialog, lblTitle, content, buttons:buttonList};

	obj.show = _ => dialog.showModal();
	obj.hide = _ => dialog.close(_);

	form.onsubmit = ev => {
		if(dialog.returnValue && obj.onsubmit && obj.onsubmit())
			ev.preventDefault();
	};

	dialog.onclose = _ => {
		dialog.remove();
		obj.onclose && obj.onclose();
	};

	obj.addButton = function(label, value, action) {
		if(typeof value === "function" && action == null) {
			action = value;
			value = null;
		}

		const btn = createElement("button", {textContent:label, value, type:(value === "ok") ? "submit" : "button"}, buttonBar);
		btn.onclick = _ => {
			if(action) action()
			else dialog.close(value);
		};
		buttonList.push(btn);
	};

	btnClose.onclick = _ => obj.hide();
	return obj;
}

function createPaintCanvas(parent, width, height, scale, onPaint) {
	const canvas = createElement("canvas", {width:(width * scale) - 1, height:(height * scale) - 1}, parent);
	const ctx = canvas.getContext("2d"), idat = ctx.createImageData(width, height);
	const state = {oldColor:"#FFFFFF", color:{hex:"#FFFFFF", r:0, g:0, b:0}};

	function setPixel(x, y) {
		x = Math.floor(x); y = Math.floor(y);

		if(x < 0 || y < 0 || x >= width || y >= height)
			return;

		ctx.fillStyle = state.color.hex;
		ctx.fillRect(x * scale, y * scale, scale - 1, scale - 1);

		x = ((y * width) + x) * 4;
		(y = idat.data)[x++] = state.r;
		y[x++] = state.g;
		y[x++] = state.b;
		y[x] = 255;
	}

	function cancelEvent(ev) {
		ev.preventDefault();
		ev.stopPropagation();
	}

	function handleEvent(ev) {
		const rect = canvas.getBoundingClientRect();
		const x = Math.floor((ev.x - rect.left) / scale);
		const y = Math.floor((ev.y - rect.top) / scale);

		if(ev.type === "pointerdown" || ev.type === "pointerup") {
			if(state.down = (ev.type === "pointerdown")) {
				state.startx = x;
				state.starty = y;
			}
		}

		if(x == state.x && y == state.y && state.down == state.previousDown)
			return; // prevent retriggering

		state.x = x;
		state.y = y;
		state.previousDown = state.down;

		if(state.down) {
			setPixel(x, y);
			onPaint && onPaint(x, y, state.color);
		}
	}

	function setColor(color) {
		setColorValue(parseInt(color.substring(1), 16));
	}

	function setColorValue(color) {
		state.color.r = (color >>> 16) & 255;
		state.color.g = (color >>> 8) & 255;
		state.color.b = color & 255;
		state.color.hex = "#" + toHex(color, 6);
	}

	function clear() {
		for(var y = 0; y < width; y++)
			for(var x = 0; x < height; x++)
				setPixel(x, y);
	}

	// Attach events
	["mousedown", "mousemove", "mouseup", "touchstart", "touchend", "touchmove", "contextmenu"].forEach(ev => canvas.addEventListener(ev, cancelEvent));
	["pointerdown", "pointermove", "pointerup"].forEach(ev => canvas.addEventListener(ev, handleEvent));

	// .
	return {setPixel, setColor, setColorValue, canvas, clear, color:state.color, imageData:idat};
}

function toHex(x, l) {
	x = (x >>> 0).toString(16).toUpperCase();
	while(x.length < l) x = "0" + x;
	return x;
}

function dumpBytes(dataView, start, end) {
	const lines = [];
	const bytes = new Array(16).fill("  ");
	const chars = new Array(16).fill(" ");

	if(start === undefined) start = 0;
	if(end === undefined) end = dataView.byteLength;

	for(; start < end; start++) {
		const x = dataView.getUint8(start);
		bytes[start & 15] = toHex(x, 2);
		chars[start & 15] = String.fromCharCode(0x20 <= x && x < 0x7F ? x : 0x2E);

		if((start & 15) == 15)
			lines.push(`${toHex(start & 0xFFF0, 4)}  ${bytes.join(" ")}  ${chars.join("")}`);
	}

	if(start & 15) {
		for(var i = start & 15; i < 16; i++) {
			bytes[i] = "  ";
			chars[i] = "";
		}

		lines.push(`${toHex(start & 0xFFF0, 4)}  ${bytes.join(" ")}  ${chars.join("").trim()}`);
	}

	return lines.join("\n");
}

function logMsg(type, msg, ...lines) {
	const item = createElement("div", {className:`log ${type}`}, preLog);
	createElement("strong", {textContent:msg}, item);

	lines.forEach(line => createElement("div", {textContent:line}, item));
	item.scrollIntoView({block:"end", inline:"nearest", behavior:"smooth"});
}

const logInfo = logMsg.bind(this, "info");
const logError = logMsg.bind(this, "error");
const logWarn = logMsg.bind(this, "warn");
const logDebug = logMsg.bind(this, "debug");

////////////////////////////////////////////////////////////////

const bluetoothFilters = {acceptAllDevices:true, optionalServices:[0xFFD0]};

async function connectDevice(device) {
	const name = device.name || device.id;

	const display = new MatrixDisplay();
	display.addEventListener("disconnect", onDisconnect);
	display.addEventListener("connect", onConnect);

	lblDeviceName.textContent = "Connecting\u2026";
	disp = display;

	return display.connect(device).then(_ => {
		display.bluetoothDevice.gatt.getPrimaryService(0xFFD0)
			.then(svc => svc.getCharacteristic(0xFFD2))
			.then(async rx => {
				rx.oncharacteristicvaluechanged = ev => logDebug("Got data", dumpBytes(rx.value));
				await rx.startNotifications();
				if(rx.properties.read) await rx.readValue();
			});

		return display;
	});
}

function addButton(label, action) {
	return createElement("button", {textContent:label, onclick:action}, divButtonList);
}

function createInputRow(label, parent) {
	const id = `input${label.replace(/[^\d\w]/g, "_")}`;
	const row = createElement("div", {className:"row"}, parent);
	const lblLabel = createElement("label", {textContent:`${label}: `, htmlFor:id}, row);

	return {id, row, lblLabel};
}

function addNumberInput(label, type, min, max, value, parent, onChange) {
	const obj = createInputRow(label, parent);
	const inpInput = createElement("input", {id:obj.id, type}, obj.row);
	var lblValue = null;

	if(type === "range") {
		lblValue = createElement("label", {textContent:value, htmlFor:obj.id}, obj.row);
		inpInput.oninput = _ => lblValue.textContent = inpInput.value;
	}

	obj.input = inpInput;
	inpInput.min = min = Math.min(min, max);
	inpInput.max = max = Math.max(min, max);
	inpInput.value = Math.min(max, Math.max(min, value));
	if(onChange) inpInput.onchange = _ => onChange(inpInput.valueAsNumber);

	Object.defineProperty(obj, "value", {
		get: x => inpInput.valueAsNumber,
		set: x => {
			inpInput.value = x;
			if(lblValue) lblValue.textContent = x;
		}
	});

	return obj;
}

function addCheckboxInput(label, checked, parent, onChange) {
	const obj = createInputRow(label, parent);
	const cbInput = createElement("input", {id:obj.id, type:"checkbox", checked:!!checked}, obj.row);

	obj.input = cbInput;
	if(onChange) cbInput.onchange = _ => onChange(cbInput.checked);

	Object.defineProperty(obj, "value", {
		get: x => cbInput.checked,
		set: x => cbInput.checked = x
	});

	return obj;
}

function addEnumInput(label, value, values, parent, onChange) {
	const obj = createInputRow(label, parent);
	const selInput = createElement("select", {id:obj.id, value:value || values[0]}, obj.row);

	values.forEach(v => {
		const op = createElement("option", {value:v.value || v}, selInput);
		op.textContent = v.label || op.value;
	});

	obj.input = selInput;
	if(onChange) selInput.onchange = _ => onChange(selInput.value);

	Object.defineProperty(obj, "value", {
		get: x => selInput.value,
		set: x => selInput.value = x
	});

	return obj;
}

function addTextInput(label, type, value, parent, onChange) {
	const obj = createInputRow(label, parent);
	const inpInput = createElement("input", {id:obj.id, type, value:value || ""}, obj.row);

	obj.input = inpInput;
	if(onChange) inpInput.onchange = _ => onChange(inpInput.value);

	Object.defineProperty(obj, "value", {
		get: x => inpInput.value,
		set: x => inpInput.value = x
	});

	return obj;
}

function promptCommand(title, args, action) {
	const dialog = createDialog(title);

	args = args.map((e, i) => {
		var el;
		switch(e.type) {
			case "range":
			case "number":
				el = addNumberInput(e.label, e.type, e.min, e.max, e.value, dialog.content);
				break;

			case "bool":
				el = addCheckboxInput(e.label, e.value, dialog.content);
				break;

			case "enum":
				el = addEnumInput(e.label, e.value, e.values, dialog.content);
				break;

			case "color":
			case "date":
			case "time":
			case "text":
				el = addTextInput(e.label, e.type, e.value, dialog.content);
				break;
		}

		return _ => el.value;
	});

	dialog.onsubmit = _ => {
		action.apply({}, args.map(x => x()));
	};

	dialog.addButton("OK", "ok");

	dialog.show();
	dialog.content.classList.add("command-args");
	dialog.content.querySelector("input, textarea, select").focus();
}

var disp;

btnConnect.onclick = async function() {
	if(disp) {
		disp.disconnect();
		disp = null;
		return;
	}

	const bt = navigator.bluetooth;
	const previousDevices = "getDevices" in bt ? await bt.getDevices() : [];
	var promise;

	btnConnect.disabled = true;

	if(previousDevices.length == 0)
		promise = bt.requestDevice(bluetoothFilters).then(connectDevice);
	else {
		promise = new Promise((succ, fail) => {
			const dialogList = createDialog("Reconnect\u2026");

			previousDevices.forEach(pd => {
				const row = createElement("div", {className:"row"}, dialogList.content);
				const btnDev = createElement("button", {className:"device", textContent:pd.name || pd.id}, row);
				const btnDel = createElement("button", {className:"fa delete", textContent:"\uF1F8", type:"button"}, row);

				btnDev.onclick = _ => connectDevice(pd).then(succ).catch(fail);
				btnDel.onclick = _ => {
					row.remove();
					pd.forget();
				};
			});

			const rowOther = createElement("div", {className:"row"}, dialogList.content);
			const btnOther = createElement("button", {textContent:"Other\u2026"}, rowOther);
			btnOther.onclick = _ => bt.requestDevice(bluetoothFilters).then(connectDevice).catch(fail);

			dialogList.content.classList.add("reconnect-ui");
			dialogList.onclose = e => {(e = new Error()).name = "NotFoundError"; fail(e)};
			dialogList.show();
		});
 	}

	promise.then(display => {
		lblDeviceName.textContent = display.name;
	})
	.catch(ex => {
		if(ex.name === "NotFoundError") return;
		lblDeviceName.textContent = "[disconnected]";
		throw ex;
	})
	.finally(_ => btnConnect.disabled = false);
};

////////////////////////////////////////////////////////////////

function onDisconnect(ev) {
	lblDeviceName.textContent = "[disconnected]";

	if(ev.detail.connectionLost)
		logWarn(`Connection to ${ev.detail.name} lost`);
	else
		logInfo(`Disconnected from ${ev.detail.name}`);
}
 
function onConnect(ev) {
	btnConnect.textContent = "Disconnect";
	lblDeviceName.textContent = disp.name;
	logInfo(`Connected to: "${disp.name}"`);
}

////////////////////////////////////////////////////////////////

addButton("Toggle power", function() {
	disp && disp.setPowerOn(!disp.powerState);
}).dataset.icon = "\uF011";

addButton("Set brightness", function() {
	const dialog = createDialog("Set brightness");
	addNumberInput("Level", "range", 0, 100, disp ? disp.brightness : 100, dialog.content, x => disp && disp.setBrightness(x));
	dialog.show();
}).dataset.icon = "\uF042";

addButton("Draw", function() {
	const dialog = createDialog("Draw");
	const inpFile = createElement("input", {type:"file", accept:"image/*", style:{display:"none"}}, dialog.content);
	const img = createElement("img", {style:{display:"none"}}, dialog.content);
	const paintCanvas = createPaintCanvas(dialog.content, 16, 16, 16, (x, y, color) => {
		disp && disp.setPixel(x, y, color.r, color.g, color.b);
	});
	const toolbar = createElement("div", {className:"toolbar"}, dialog.content);
	const state = {oldColor:"#FFFFFF"};

	inpFile.onchange = function() {
		if(inpFile.files == 0) return;
		img.src = URL.createObjectURL(inpFile.files[0]);
	};

	img.onload = function() {
		const oldColor = paintCanvas.color.hex;
		const can = new OffscreenCanvas(16, 16);
		const ctx = can.getContext("2d");

		ctx.fillStyle = "#000";
		ctx.fillRect(0, 0, 16, 16);
		ctx.drawImage(img, 0, 0, 16, 16);

		const idat = ctx.getImageData(0, 0, 16, 16).data;
		for(var y = 0; y < 16; y++)
		for(var x = 0; x < 16; x++) {
			const p = (y * 16) + x, i = p * 4;
			const r = idat[i], g = idat[i + 1], b = idat[i + 2];

			paintCanvas.setColor("#" + toHex((r << 16) | (g << 8) | b, 6));
			paintCanvas.setPixel(x, y);
			if(disp) disp.pixelData[0][p] = (r << 16) | (g << 8) | b;
		}

		paintCanvas.setColor(oldColor);
		URL.revokeObjectURL(img.src);

		if(!disp) return;
		disp.sendCommand(0x00, [0x13]); // ???
		disp.sendImage();
		disp.enterDrawingMode();
	};

	// Add toolbar buttons
	createElement("input", {type:"color", value:"#FFFFFF", className:"draw-color", events:{change:function() {
		paintCanvas.setColor(this.value);
	}}}, toolbar);

	createElement("button", {type:"button", textContent:"Pen", dataset:{icon:"\uF040"}, events:{click:function() {
		paintCanvas.setColor(state.oldColor);
	}}}, toolbar);

	createElement("button", {type:"button", textContent:"Erase", dataset:{icon:"\uF12D"}, events:{click:function() {
		state.oldColor = paintCanvas.color.hex;
		paintCanvas.setColor("#000000");
	}}}, toolbar);

	createElement("button", {type:"button", textContent:"Clear", dataset:{icon:"\uF1F8"}, events:{click:function() {
		const oldColor = paintCanvas.color.hex;
		paintCanvas.setColor("#000000");
		paintCanvas.clear();
		paintCanvas.setColor(oldColor);
		disp && disp.clearDrawing();
	}}}, toolbar);

	createElement("button", {type:"button", textContent:"Open", dataset:{icon:"\uF07C"}, events:{click:function() {
		inpFile.click();
	}}}, toolbar);

	dialog.onclose = function() {
		// leave drawing displayed
		//disp && disp.sendCommand(0x00, [0x12]);
	};

	paintCanvas.setColor("#FFFFFF");
	dialog.content.classList.add("draw-ui");
	dialog.show();

	// Initialize drawing with current image
	const oldColor = paintCanvas.color.hex;
	if(!disp) {
		paintCanvas.setColor("#000000");
		paintCanvas.clear();
		paintCanvas.setColor(oldColor);
		return;
	}

	for(var y = 0; y < 16; y++)
	for(var x = 0; x < 16; x++) {
		const k = disp.pixelData[0][(y * 16) + x];
		paintCanvas.setColor("#" + toHex(k, 6));
		paintCanvas.setPixel(x, y);
	};

	paintCanvas.setColor(oldColor);
	disp.enterDrawingMode();
}).dataset.icon = "\uF1FC";

addButton("Set color", function() {
	const dialog = createDialog("Set color");

	addTextInput("Color", "color", "#FF0000", dialog.content, color => {
		color = parseInt(color.substring(1), 16);
		disp && disp.setSolidColor(color >>> 16, color >>> 8, color);
	});

	addNumberInput("Brightness", "range", 0, 100, disp ? disp.brightness : 0, dialog.content, value => {
		disp && disp.setBrightness(value);
	});

	dialog.show();
}).dataset.icon = "\uF0EB";

addButton("Set effect", function() {
	const dialog = createDialog("Set effect");
	const divEfList = createElement("div", {className:"effect-list"}, dialog.content);
	const divPalette = createElement("div", {className:"palette-list"}, dialog.content);
	const btnAddColor = createElement("button", {type:"button", textContent:"\uF067", className:"fa palette-button"}, divPalette);

	const inpSpeed = addNumberInput("Speed", "range", 0, 100, 50, dialog.content, v => disp && disp.setEffectSpeed(v));
	const inpBrightness = addNumberInput("Brightness", "range", 0, 100, disp ? disp.brightness : 100, dialog.content, v => disp && disp.setBrightness(v));

	const effects = ["rolling", "confetti", "snow", "bands", "barber", "hazard", "random"].map((name, i) => {
		const btn = createElement("span", {className:`effect-icon ${name}`}, divEfList);
		btn.addEventListener("click", selectEffect.bind(btn, i));
		return btn;
	});

	const effectPalette = [];
	var isUpdating = false;

	//--------------------------------------------------------------

	function sendPalette() {
		disp && disp.setEffectPalette(effectPalette.map(e => parseInt(e.color.substring(1), 16)));
	}

	function addColor(color) {
		if(effectPalette.length == 16) return; // no more colors for you
		const index = effectPalette.length;
		const obj = {};

		const item = createElement("span", {className:"color-item"});
		const btnColor = createElement("input", {type:"color", value:color || "#FFFFFF", className:"palette-button"}, item);
		const btnDel = createElement("span", {textContent:"\uF056", className:"fa delbtn"}, item);

		obj.remove = force => {
			if(!force && effectPalette.length == 1) return;
			if(force) effectPalette.splice(index, 1);
			item.remove();
			!isUpdating && sendPalette();
			btnAddColor.disabled = (effectPalette.length == 16);
		};

		btnDel.onclick = btnColor.oncontextmenu = ev => {
			ev.preventDefault();
			obj.remove();
		};

		btnColor.oninput = _ => {
			clearTimeout(obj.sendTimeout);
			obj.sendTimeout = setTimeout(sendPalette, 50);
		};

		Object.defineProperty(obj, "color", {
			get: x => btnColor.value,
			set: x => btnColor.value = x
		});

		divPalette.insertBefore(item, btnAddColor);
		effectPalette.push(obj);

		if(!isUpdating) sendPalette();
		btnAddColor.disabled = (effectPalette.length == 16);
	}

	function selectEffect(e) {
		effects.forEach(fx => fx.classList[this == fx ? "add" : "remove"]("selected"));

		// Clear palette list
		isUpdating = true;
		while(effectPalette.length)
			effectPalette.pop().remove(true);

		if(disp) {
			const eff = disp.effectData[e];
			inpSpeed.value = eff.speed;
			inpBrightness.value = disp.brightness;

			eff.palette.forEach(p => addColor("#" + toHex(p, 6)));
			disp.setEffectNumber(e);
			sendPalette();// disp.setEffectPalette(eff.palette);
			disp.setEffectSpeed(inpSpeed.value);
		}

		isUpdating = false;
	}

	if(!disp) return;
	const efn = disp && disp.currentEffect > -1 ? disp.currentEffect - 1 : 0;
	selectEffect.call(effects[efn], efn);

	disp.setPowerOn(true);
	btnAddColor.onclick = _ => addColor();
	dialog.content.classList.add("effect-ui");
	dialog.show();
}).dataset.icon = "\uF0D0";

//--------------------------------------------------------------

addButton("Game of Life", function() {
	const playfield = new Array(16 * 16);
	const palette = ["#000077", "#3333FF"];
	const gameState = {};
	var animInterval = 0;

	const dialog = createDialog("Game of Life");
	const divPalette = createElement("div", {}, dialog.content);
	const inpColor0 = createElement("input", {type:"color", value:palette[0]}, divPalette);
	const inpColor1 = createElement("input", {type:"color", value:palette[1]}, divPalette);
	const canvas = createPaintCanvas(dialog.content, 16, 16, 16, (x, y, color) => {
		
	});
	const lblState = createElement("label", {}, dialog.content);

	// Initialize playfield
	function reset() {
		clearInterval(animInterval);
		gameState.generation = 0;
		gameState.repeatCount = 0;
		animInterval = 0;

		for(var i = 0; i < playfield.length; i++) {
			const set = Math.random() > 0.5 ? 1 : 0;
			playfield[i] = set;
			gameState.population += set;
		}

		frameUpdate();
	}

	function frameUpdate() {
		const previous = new Array(playfield.length).fill().map((e, i) => playfield[i]);
		const prevPop = gameState.population;

		gameState.population = 0;
		gameState.generation++;
		playfield.fill(0);

		for(var y = 0; y < 16; y++)
		for(var x = 0; x < 16; x++) {
			var n = 0, yy;

			if(y > 0) {
				yy = ((y - 1) * 16) + x;
				n += x >  0 && previous[yy - 1]; // tl
				n += previous[yy]; // tm
				n += x < 15 && previous[yy + 1]; // tr
			}

			if(y < 15) {
				yy = ((y + 1) * 16) + x;
				n += x >  0 && previous[yy - 1]; // bl
				n += previous[yy]; // bm
				n += x < 15 && previous[yy + 1]; // br
			}

			yy = (y * 16) + x;
			n += x >  0 && previous[yy - 1]; // bl
			n += x < 15 && previous[yy + 1]; // br

			const l = previous[yy];
			yy = (l && (n == 2 || n == 3)) + (!l && n == 3);
			yy -= (l && n < 2);

			yy = 0 + (yy > 0);
			playfield[(y * 16) + x] = yy;
			gameState.population += yy;
			canvas.setColor(palette[yy]);
			canvas.setPixel(x, y);

			disp && disp.setPixel(x, y, canvas.color.r, canvas.color.g, canvas.color.b);
		}

		lblState.textContent = `Gen: ${gameState.generation}; Pop: ${gameState.population}`;

		// Stop simulation after 5 generations with same population
		if(prevPop != gameState.population)
			gameState.repeatCount = 0;
		else {
			if((++gameState.repeatCount) == 5)
				pause();
		}

		disp && disp.sendImage();
	}

	function pause() {
		clearInterval(animInterval);
		animInterval = 0;
		updateButtonText();
	}

	function resume() {
		animInterval = setInterval(frameUpdate, disp ? 1000 : 250);
		updateButtonText();
	}

	function updateButtonText() {
		dialog.buttons[0].textContent = animInterval ? "Pause" : "Run";
	}

	inpColor0.oninput = _ => palette[0] = inpColor0.value;
	inpColor1.oninput = _ => palette[1] = inpColor1.value;

	addNumberInput("Brightness", "range", 0, 100, disp ? disp.brightness : 100, dialog.content, v => disp && disp.setBrightness(v));

	dialog.addButton("Run", function() {
		if(animInterval)
			pause();
		else
			resume();
	});

	dialog.addButton("Step", function() {
		pause();
		frameUpdate();
	});

	dialog.addButton("Reset", reset);

	dialog.onclose = function() {
		//disp && disp.sendCommand(0x00, [0x12]);
		clearInterval(animInterval);
	};

	if(disp) {
		disp.currentMode = -1; // reset mode
		disp.sendCommand(0x00, [0x13]);
	}

	dialog.show();
	reset();
}).dataset.icon = "\uF00A";

addButton("Script", function() {
	const dialog = createDialog("Script");
	const divToolbar = createElement("div", {className:"toolbar"}, dialog.content);
	const divMain = createElement("div", {className:"main"}, dialog.content);
	const divSub = createElement("div", {className:"sub"}, dialog.content);
	const state = {};

	const btnStop = createElement("button", {textContent:"Stop", type:"button"}, divToolbar);
	const btnRun = createElement("button", {textContent:"Run", type:"button"}, divToolbar);
	createElement("span", {className:"vert"}, divToolbar);
	const btnSave = createElement("button", {textContent:"Save", type:"button"}, divToolbar);
	const btnOpen = createElement("button", {textContent:"Open", type:"button"}, divToolbar);

	const divHidden = createElement("div", {style:{display:"none"}}, divToolbar);
	const inpFile = createElement("input", {type:"file", accept:"text/plain, text/javascript"}, divHidden);
	const aDownload = createElement("a", {}, divHidden);

	const boxCode = createElement("textarea", {}, divMain);
	const ifrSandbox = createElement("iframe", {src:"about:blank", width:1, height:1}, divMain);

	const spanLineNo = createElement("span", {textContent:"Ln 1/1"}, divSub);
	const spanColNo = createElement("span", {textContent:"Col 1"}, divSub);
	const spanMsg = createElement("span", {textContent:""}, divSub);

	function stopCode() {
		spanMsg.textContent = "";
		ifrSandbox.contentWindow.location.replace("about:blank");
		URL.revokeObjectURL(state.lastScriptURL);
	}

	function runCode() {
		stopCode();
		state.lastScriptURL = URL.createObjectURL(new Blob([boxCode.value], {type:"text/javascript"}));
		ifrSandbox.contentWindow.location.replace(`script_runner.html?script_url=${state.lastScriptURL}&t=${Date.now()}`);
	}

	function saveCode() {
		URL.revokeObjectURL(aDownload.href);
		aDownload.href = URL.createObjectURL(new Blob([boxCode.value], {type:"text/javascript"}));
		aDownload.download = "ledmatrix_script.js";
		aDownload.click();
	}

	function keyHandler(ev) {
		const key = ev.code || ev.key.replace(/^(.?)/, (m, a) => a.toUpperCase());

		if(key === "Tab") {
			document.execCommand("insertText", null, "\t");
			return true;
		}

		if(key === "F9" || (ev.ctrlKey && ["NumpadEnter", "Enter"].indexOf(key) > -1)) {
			runCode();
			return true;
		}
	}

	function messageHandler(ev) {
		const m = ev.data;

		switch(m.type) {
			case "error": {
				const e = m.data.error, l = m.data.lineNumber, c = m.data.columnNumber;
				spanMsg.textContent = `${e.name}: ${e.message} @ ${l},${c}`;
				alert(e.stack ? `${e.name}: ${e.message}\n\n${e.stack}` : e.message || e);
				break;
			}

			case "updateDisplay":
				m.pixelData.forEach((p, i) => disp && (disp.pixelData[0][i] = p));
				m.sendImage();
				break;

			case "command":
				disp && disp.sendCommand(m.id, m.data);
				break;
		}
	}

	function findCursor() {
		const text = boxCode.value, lines = text.split("\n");
		const textBefore = text.substring(0, boxCode.selectionStart);
		const lineNo = textBefore.split("\n").length;

		spanLineNo.textContent = `Ln ${lineNo}/${lines.length}`;
		spanColNo.textContent = `Col ${textBefore.split("\n")[lineNo - 1].length + 1}`;
	}

	addEventListener("message", messageHandler, true);
	inpFile.addEventListener("change", _ => inpFile.files[0].text().then(t => boxCode.value = t));
	btnSave.addEventListener("click", saveCode);
	btnOpen.addEventListener("click", _ => inpFile.click());

	boxCode.addEventListener("click", findCursor);
	boxCode.addEventListener("keyup", findCursor);
	boxCode.addEventListener("keydown", ev => {
		findCursor();
		keyHandler(ev) && ev.preventDefault();
	});

	btnStop.onclick = stopCode;
	btnRun.onclick = runCode;
	dialog.onclose = _ => removeEventListener("message", messageHandler, true);


	dialog.content.classList.add("script-ui");
	dialog.show();
}).dataset.icon = "\uF121";

//--------------------------------------------------------------

addButton("Send command", function() {
	promptCommand("Send custom command", [
		{label:"ID", type:"number", min:-127, max:255, value:0},
		{label:"Data", type:"text"}
	], function(id, data) {
		data = data.trim();

		if(data.match(/[^\dA-F\s]/i)) 
			return alert("Data contains invalid input!");

		data = data.length ? data
			.replace(/[^\dA-F]+/gi, " ")
			.replace(/([\dA-F]{2})/gi, "$1 ")
			.trim()
			.replace(/\s+/g, " ")
			.split(" ")
			.map(x => parseInt(x, 16)) : null;

		disp && disp.sendCommand(id, data);
		return true;
	});
}).dataset.icon = "\uF013";

addButton("Reset", function() {
	disp && disp.sendCommand(0x00, [0x15]);
}).dataset.icon = "\uF021";

//--------------------------------------------------------------

onunhandledrejection = ex => {
	console.error(ex);
	alert(ex.reason || ex);
};

if(btnConnect.disabled = !("bluetooth" in navigator))
	logError(lblDeviceName.textContent = "[Bluetooth not available]");
