# LED Matrix panel

These are 16x16 RGB LED (NeoPixel) matrix displays, seemingly sold as cheap-ish novelty devices. They communicate via Bluetooth (because why wouldn't they?) via the vendor-defined characteristic `0xFFD1` under service ID `0xFFD0`.

Every command packet is made up as follows:

```BC [id] [data] [checksum] 55```

where:
- `BC`: is the command header (188 in hex)
- `[id]`: is the command ID. Some commands use a second byte for different actions (see following section).
- `[data]`: is any number of bytes for the command.
- `[checksum]`: is the sum of the command ID and data bytes, sent as a single byte.
- `55`: is the command trailer (85 in hex).

Unknown or malformed commands seem to be ignored with no effect whatsoever.

The Bluetooth service also exposes another notify-only characteristic, `0xFFD2`, but doesn't seem to be used so enabling notifications is likely not needed.

## Data types

Unless otherwise noted, all commands and their parameters are sent as bytes, with the exception of color values which are sent as R, G, B triplets:

- `FF 00 00` would be 🟥 Red,
- `00 FF 00` would be 🟩 Green,
- `00 00 FF` would be 🟦 Blue,
- ...and so on.

## Pixel data

Pixel data gets sent in RGB24 format, from left to right and top to bottom, two rows at a time (32 pixels). A full image gets sent in 8 parts.

The transfer is slow and dependent on the device type and possibly star alignment too. You'd be lucky to get more than 1fps.

...unless you misuse a feature ;)

## Command reference

These are the commands that I've discovered so far. Commands in titles are in the form of `ID data/...` where data or "..." may be any amount of bytes

### Power - `FF state`

Sets the display's power state.

- `state`: Set to `00` to turn it off or `01` to turn it on.

### Enter drawing mode - `00 01`

Allows to draw on the display. Enables commands `00 0D` and `01 01 ...`.

### Enter Lamp mode - `00 0B`

Tells the display to accept command `0B ...`.

### Clear drawing - `00 0D`

Clears the current drawing.

\* only on drawing mode.

### SetBrightness - `00 10 value`

Sets the brightness level.

- `value`: The brightness level from 0-100

### Reset - `00 15`

Resets the device to its default settings.

Or, it would do that but instead sets itself to Rhythm Mode 1.

### Set pixel - `01 01 00 yx rgb`

Sets a pixel to the specified RGB color

- `yx`: Location. Upper 4 bits are Y coordinate and lower 4 are X coordinates.
- `rgb`: RGB24 Color triplet.

\* only on drawing mode.

### \[used by Message feature\] - `03 subcommand ...`

No idea what to call this one but the app uses it to display a Text Message by showing pairs of letters. A better usage of this command might have been to display an animation with better framerate and without depending of the app.

#### Subcommands

**Start upload - `F1 frames`**

Tells the display a new image is about to be uploaded

- `frames`: Is the amount of subimages there are. Range between 1 to 10

**End upload - `F2 frames`**

Tells the display we're done stuffing pixels and it should display the image now.

**Upload pixel data - `frame part rgbdata`**

Uploads a 16x2 pixel section of image to the display. This subcommand takes IDs 1 to 10.

- `frame`: Which subimage data is being sent to
- `part`: Which section to update (1-10)
- `rgbdata`: Pixel. RGB24

**Animation speed - `07 speed`**

Sets the speed frames will change

- `speed`: How fast to "animate" (0-100)

ℹ NOTE: This command is also used when sending subimage 7, part (0-100). The display can tell whether this is a part of an image or the animation rate

### Light effects - `0A subcommand ...`

Sets the display to a light show mode, sequencing between chosen colors. The app limits to 7 colors but 16 are possible (maybe more but not sure about how much memory is available).

#### Subcommands

**Set effect - `01 type`**

Starts an effect on the display. Palette is unknown at this time so that should be the next thing to set.

- `type`: Can be one of the following options
	- `01`: vertical shift down (random color from palette)
	- `02`: confetti
	- `03`: "snow", background fades between palette
	- `04`: shift palette from the left
	- `05`: barber pole
	- `06`: barber pole (black background)
	- `07`: random noise

**Set palette - `02 count rgb0 ... rgbN`**

Set the color palette to use for this effect

- `count`: How many colors. from 1 to 16 (maybe more)
- `rgb0` ... `rgbN`: Color palette entries. RGB24

⚠ WARNING: Do not send a 0 length palette. This **will kill** the display! (ask me how I know *!* :D )

**Set speed - `07 speed`**

Sets the animation frame rate

- `speed`: How fast to change frames. 0 to 100

### SetColor - `0B rgb`

Sets the entire display to a single color. Can be sent only after sending command `00 0B` (doesn't seem to be needed afterwards unles you go to another mode)

- `rgb`: Color to display. RGB24

### "Rhythmic Lights" - `0C 01 type`

Sets the display in a special mode where it reacts to music.

- `type`: Which image to display. 1 or 2

ℹ NOTE: Depending on your display, it may be Pulsating Heart for 0 or "Wavelength" for 1 - not sure if there's more variants so.... yea

### Set image - `0F subcommand ...`

Sets a static image to display. To have some sense of animation, just shove these commands as needed, just not too fast as the display may crash or at best, be unable to catch up.

#### Subcommands

**Start upload - `F1 08`**

Tells the display a new image is about to be uploaded. Unlike command `03 F1`, this has a fixed value of 8 for the last byte.

**Image part - `index pixeldata`**

Uploads a 16x2 pixel section of image to the display. This subcommand takes IDs 1 to 8.

**End upload - `F2 08`**

Tells the display we're done stuffing pixels and it should display the image now.

## Unknown commands

The following commands get sent at certain moments. Not sure what do they do, though.

- `00 02`: ????

- `00 11 F1`: Sent before issuing command `0F F1 08` (Set Image:Start) using the "Save to display" button on certain menus.

- `00 11 F2`: Sent after issuing command `0F F2 08` (Set Image:End), using the "Save to display" button on certain menus.

- `00 12`: Sent randomly. Maybe a heartbeat command?

- `00 13`: Sent before uploading an image
