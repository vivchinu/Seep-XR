# SEEP

A backrooms horror game for Quest 3, played in the headset's browser. You ride a lift down to Level -13. Something liquid is leaking out of it, and it has learned to stand up and look like people. Find where it comes from, shut it off, get back to the lift. You film the whole thing, so you see it through a camcorder's viewfinder.

**Play it: https://vivchinu.github.io/Seep-XR/** (in the Quest 3 browser, or on a PC)

The maze is different every time. A test bot that already knows every answer needs about 4 minutes, so expect a first run to take much longer.

**Warning:** jump scares, sudden loud sound and flashing red light. The start page has a Reduced flashing setting.

## Play on a Quest 3

Open https://vivchinu.github.io/Seep-XR/ in the headset's browser and press **Enter VR**. There is nothing to install.

## Run it from this folder

You need [Node.js](https://nodejs.org) 22.12 or newer on the PC. Run `npm install` once in this folder.

### Over Wi-Fi

1. Put the PC and the headset on the same Wi-Fi.
2. Run `npm run quest`. If Windows asks, allow Node on private networks.
3. In the Quest browser, open the **Network** address it prints, for example `https://192.168.1.20:5174`.
4. The browser warns about the certificate, because this PC made it itself. Choose Advanced, then Proceed. VR only works over https.
5. Press **Enter VR**.

### Over USB (no certificate warning)

1. Turn on developer mode for the headset and plug it in.
2. Run `npm run preview`.
3. In a second terminal, run `& "$env:USERPROFILE\.metavr\bin\metavr.exe" adb reverse tcp:5174 tcp:5174` (or `adb reverse tcp:5174 tcp:5174` if you have adb).
4. In the Quest browser, open `http://localhost:5174` and press **Enter VR**.

If it stutters, set **VR picture** to Fast on the start page. The game also helps itself: if the headset can't keep up for a few seconds, it turns off the torch's shadows first, then the fine surface detail.

### On the PC

Run `npm run preview`, open `http://localhost:5174`, choose **Play on this screen**. Use headphones.

## Controls

| | Quest controllers | Keyboard and mouse |
| --- | --- | --- |
| Move, sprint | Left stick, click it to sprint | WASD, Shift |
| Turn | Right stick, or turn your body | Mouse |
| Torch on or off | A | F |
| Flash burst (opens its chest) | Right trigger | Left click |
| Charge the torch | Shake your right hand | Hold R |
| Buttons, levers, cores | Poke them, or reach and grip | E |
| Pick up, put down | Left grip | E |
| Throw | Swing your left hand and let go | Right click |
| Spray an extinguisher | Left trigger | Hold right click |
| Hide in a locker, get out | Poke the handle. Push the left stick forward to get out | E |
| Valves | Grip and turn your wrist, or walk the wheel round | Hold E |
| Where to go | Look at your left wrist | Hold Tab |
| Arcade joystick | Grab it, or use a thumbstick | WASD |
| Pull free of a hand | Shake your hands, or flash it | Tap E, or flash it |
| Leave a cabinet | B or Y, or step back | Q |

## Film looks

**Film look** on the start page changes the colour of the whole game, in VR and on a PC. Each look is a LUT (a colour table).

| Look | What it does |
| --- | --- |
| Level -13 | The normal look: sickly yellow light, deep reds |
| Worn tape | Faded, with lifted blacks |
| Bleach bypass | Hard contrast, little colour |
| Night shot | A camcorder's green night mode |
| Off | No colour change |
| Load a .cube file | Your own LUT, for example one exported from DaVinci Resolve or Photoshop. 1D and 3D LUTs both work. The file stays on your device |

When something hunts you, the colour drains out of everything except red. Night shot and Off don't do this, and with your own file the effect is weaker.

## How to survive (spoilers)

- **The goo** watches you first, sometimes dressed as a person. When it hunts, flash it twice or more, or break its line of sight. Later it splits into several people. It cannot enter the safe room.
- **It has three weaknesses.** Killing it buys about a minute of quiet before it grows back.
  - **Sound:** it goes to the last thing it heard. Throw a bottle or a can away from you, or switch on a radio and walk off. It stops to dance to the music.
  - **Cold:** take a fire extinguisher off the wall and spray it for about a second, up close. It freezes solid for six seconds. Punch it, throw something at it, or press E to break it.
  - **Light:** a flash opens its chest. Keep the torch on the glowing heart for a second and a half and it burns out.
- **The bride** glides ahead of you in a long gown and veil, humming, and she goes the way you need to go. Follow her with your torch off her. If you light her for too long, or come too close, she turns round.
- **Lockers** hide you if it did not see you get in. Your torch goes off by itself; leave it off. Don't stay long.
- **Phones** ring when it is quiet. Each one tells you something true.
- **The walls** have eyes. They look around for you, then all stop on you at once. While they watch, the goo comes back sooner. Hold your torch on them and they shut.
- **Hands** reach out of holes in the walls. If one catches you, you can't walk, you lose health and the noise draws the goo. Torchlight makes them curl back, so light the wall before you walk past it.
- **The viewfinder** counts faces, draws a box round each one it finds, and shows TRACKING when you are being hunted. It sometimes finds a face where you can't see one. You can turn it off on the start page (**Recording display**).
- **Arcade:** find the maintenance room and switch on breakers that add up exactly. Then win SEEP-MAN. Some of the old TVs have legs.
- **Big Top:** play back what the organ plays, three rounds. Then win HEADLINERS. Take the core and run: the goo comes for you.
- **The Drain:** the cabin is alive. Move while it snores, freeze when its eyes open. The door code is painted on the walls and only shows in your torch beam.
- **The Source:** put the three cores in the gate, shut the three valves, then run for the lift.

## Working on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Game with live reload at `http://localhost:5173` |
| `npm test` | Checks 150 generated mazes, checks that every hand and eye has a solid wall behind it, lets bots play the arcade games, and checks the film looks, how the creatures move and that each of the ghost's weaknesses works |
| `npm run deploy` | Builds the game and puts it online through the `gh-pages` branch |
| `npm run models` | Rebuilds `public/models` from the original downloads (`MODEL_SRC` sets the folder) |
| `node tools/make-hand.mjs` | Rebuilds the player's hand, `public/models/hand.glb`, with its 17 joints |

Two more checks run in the browser console while `npm run dev` is on:

- `http://localhost:5173/?dev&seed=7`, then `(await import('/tests/playthrough.mjs')).run({ calm: false })`: a bot plays the whole game with the keyboard controls.
- `http://localhost:5173/?dev&emu&seed=7`, press Enter VR, then `(await import('/tests/quest.mjs')).run()`: an emulated Quest 3 tries the main controller actions. Add `&tick` to the address if the browser window is hidden.
- `http://localhost:5173/?dev&tick&seed=7`, then `(await import('/tests/things.mjs')).run()`: uses every loose object and every weakness once.

`tests/look.mjs` puts several views side by side (`tour`), makes film strips of an animation (`film`) and measures drawing cost (`cost`).

The main files are `src/game.js` (story, deaths, pacing), `src/monsters/` (creatures, and the hands and eyes in the walls), `src/fx/` (viewfinder, tape look, glitches, film looks, torch shadows), `src/puzzles/`, `src/arcade/`, `src/world/` (maze and lighting) and `src/audio/`.

See [CREDITS.md](CREDITS.md) for the model authors and what you may do with them.
