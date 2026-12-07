# Space Shards: Game Design

This document holds the agreed design for Space Shards. Steve approves every change to it. Sections are added as decisions are made, and the code is built to what is written here.

The design principles that guide every decision are set out in CLAUDE.md.

## 1. Heritage and Changes

Space Shards honours the classic rock-shooting game and is not ruled by it. The table below records what is kept and what is changed.

| Element | Classic | Space Shards |
| --- | --- | --- |
| Rock sizes | Large, medium and small | Kept: three size bands, each easy to recognise |
| Hits to split a rock | One | Large 3, medium 2, small 1 |
| Splitting | A rock is replaced by two smaller rocks | The rock physically breaks along its fault lines. The number of pieces varies |
| Rock motion | Constant drift. Rocks pass through each other | Each hit knocks the rock away. It then eases back to its drift speed. Rocks that meet bounce apart, the smaller pushed harder, with a soft knock |
| Rock spin | Flat, or none | Full 3D tumble, sped up by each hit, easing back to a gentle rest spin |
| Rock appearance | Fixed outlines | Every rock generated from a seed, so no two are the same |
| Rock materials | One kind of rock | Slate, grey and iron, each with its own colour, hardness and points |
| Destruction | The rock vanishes | The smallest rocks burst into debris that fades out |
| Graphics | Vector or bitmap | Low-poly 3D on a 2D backdrop, with shader effects |
| Behind the rocks | Plain black | A dim starfield that twinkles and drifts slowly, the near stars faster than the far ones, for depth |
| Brake | None | A slow brake on the down arrow |
| Firing | One shot per press | A press fires at once. Held, fire goes on shooting four times a second. Still only four bullets in flight |
| A new ship | Appears in the middle, blinking while safe | Flies in from the lives counter, nose first, and shows a faceted shell round it while it cannot be hurt |
| Clearing a level | The next wave appears | The ship flies a celebration lap round the screen as the level number shows |
| Losing a ship | The ship breaks into lines | A flash, a shock ring, pieces and sparks, and the frame's letters shake |
| Flying saucers | Saucers cross the screen in straight lines and shoot | Saucers spin and fly smooth circles as they drift across, beeping a morse message as their lights blink. They do not shoot, and steer clear of the ship if they can. They are worth a lot, and leave if not hit |
| The first levels | Four rocks at full speed from the start | Three rocks on the first level, drifting slower, reaching full speed on level 4 |
| Hyperspace | A button jumps the ship to a random place | Left out. The player keeps control of where the ship is |
| Sound | Simple chip sounds | Kept in spirit: every sound is made live in the browser, as the old sound chips made them. A rock's rumble is deeper the bigger it is |

Where a change depends on numbers, such as hits to split, the numbers are tuning values and are confirmed by play-testing.

## 2. The Asteroid

The asteroid is the central object of the game. It is designed to be reused, both on the home scene and in later games in the series.

### 2.1 Generation

Each rock is generated, not modelled by hand.

- A rock is made from a random seed. Every rock is different.
- The same seed always gives the same rock. This is how the tests check the rocks.
- The process starts with a rough low-poly lump. The lump is then cut into pieces, as described below.
- The lump is not a ball. It is stretched into an ellipse shape, and one end is fatter than the other, like an egg. The seed sets how stretched and how egg-shaped each rock is, within ranges set in the tuning file. A stretched rock keeps the bulk of its size band.

The generated shape must keep the low-poly look set out in the style guardrails.

### 2.2 Breaking Apart

A rock physically breaks apart. It is not swapped for new, smaller models.

- When a rock breaks, its own shape is cut into pieces at that moment, and the pieces fly apart.
- Each cut is a rough, uneven sheet of triangles, about the same size as the rock's own faces, so the broken faces look like real broken rock rather than clean slices.
- The cuts always run upright to the screen, never flat across it. This is a 2D game with 3D graphics, so pieces always separate sideways where the player can see them.
- The first cut runs across the direction of the blow.
- Freshly broken faces are lighter than the weathered outside, as fresh rock is, and glow hot for a moment as the rock breaks.
- Pieces too small to keep crumble into puffs of dust in the rock's colour, so every piece that stays is clearly the next size down.

### 2.3 Size Bands

Every piece falls into a size band. The player can always tell which band a rock is in.

- The bands are large, medium and small. Iron also passes through a large-medium band, between large and medium.
- The number of pieces a rock breaks into varies: two or three from a large rock, and two to four from a medium rock, unless its material says otherwise.
- Scores are set by size band, as in the classic game, then changed by the material.

The piece counts, sizes and scores are tuning values, confirmed by play-testing.

### 2.4 Hits

Larger rocks take more hits to break. Each hit shows the player it landed.

- Large rocks take 3 hits, medium 2 and small 1, before the material's change.
- The face a shot strikes glows hot orange, and cools over about a second and a half.
- A piece that breaks away starts fresh, and needs its own hits.

The number of hits for each size is a tuning value, to be confirmed by play-testing.

### 2.5 Hit Response

Every hit must be felt by the player, even when the rock does not split. The player is meant to feel they have agency at all times.

- **Feedback.** Each hit gives instant feedback: a spark, a chip of debris and a sound.
- **Push.** The hit acts at the point where the bullet strikes the rock's surface, and pushes along that face's surface direction (its normal). Its effect is worked out from the rock's real centre of gravity and the spread of its mass, both calculated from the shape of the mesh.
- **Spin.** The hit changes the rock's spin about all three axes. Bullets travel in the flat plane, but a low-poly rock's faces are angled. A hit on a face tilted towards or away from the viewer pushes partly out of the plane, and tips the rock end over end. A hit on an upright face spins it flat.
- **Knock.** The hit also pushes the rock away, as Newtonian physics says. A large rock is knocked less than a small one.
- **Movement stays 2D.** Rocks move only across the flat playfield. Their spin is full 3D.
- **Settling.** Both spin and speed then ease back, as if the rock were moving through a medium:
    - spin eases back to the rock's own rest spin speed, about its new axis
    - speed eases back to the rock's standard drift speed

Every rock always has a gentle rest spin, so the field never looks still. Each rock's seed sets the axis and the speed of its rest spin. The speed falls within a range set in the tuning file, so no two rocks turn alike. After a few hits, each rock tumbles differently from how it started.

### 2.6 Destruction

When a small rock is destroyed, it bursts into debris.

- The debris pieces are standard objects, not parts of the rock's own mesh.
- They fade out over about one second and are then removed.
- Debris, rock pieces and bullets come from object pools and are reused, so the browser does not stutter.

A finished object is returned to its pool and takes no further part in the game until it is reused.

### 2.7 Materials

Rocks are made of different materials. Each has its own colour, so the player can read how hard a rock is at a glance.

| Material | Colour | Hits | Breaking | Points |
| --- | --- | --- | --- | --- |
| Slate | Blue-grey | One fewer | Shatters from large straight into four to six small pieces | Half |
| Grey | Grey | As the size | Large, then medium, then small, as in the classic game | Normal |
| Iron | Rust red | One more | Splits into two big pieces each time, so it takes an extra break | Double |

Each rock's colour varies a little within its material, and each face is shaded a little lighter or darker. Pieces keep their rock's material.

For play-testing, a tuning switch (`everyMaterial`) puts all three materials into every level. It is on for now, so all three can be tried. The levelling work (#27) turns it off, so materials arrive level by level.

### 2.8 Tuning

All the numbers that set the feel of the game live in one readable tuning file, separate from the code. A play-test result can then be applied as a one-line change.

The tuning file holds at least:

- hits to split, for each size band
- the size range of each band
- how lumpy, how stretched and how egg-shaped rocks are
- the range of pieces each size breaks into
- drift speed, for each size band
- the strength of the spin and the knock from a hit
- the slowest and fastest rest spin speeds
- how quickly spin and speed settle back
- the debris fade time
- the score for each size band

New tuning values are added to the same file as the game grows.

The tuning file is `src/tuning.ts`. It is a TypeScript file that holds only named values, each with a comment giving its meaning and unit. The compiler checks it, so a misspelt or missing value stops the build instead of failing during play. Steve chose this format on 6 Dec 2026.

## 3. The Screen

The screen is framed to look like an arcade machine. The aim is 1980s arcade nostalgia: the frame is part of the art, as much as the game inside it.

- The play area is a fixed 4:3 shape, the shape of classic arcade and BBC Micro monitors. Everything in play stays inside it: rocks, the ship and bullets wrap around at its edges.
- A frame surrounds the play area on all four sides. The whole screen, frame included, is 16:9.
- The bands above and below the play area are each 8% of the screen's height. The bands at the sides take the remaining width, so their width follows from the other proportions.
- The left side reads S P A C E and the right side reads S H A R D S, each from top to bottom. The lettering spans the height of the play area, not the full height of the screen.
- The lives and the level sit in the top band, within the width of the play area.
- The frame's artwork and lettering are set out below.
- The screen scales to fit any window, keeping its shape. Any space left over is black.
- The game is always shown in landscape. On a phone, it locks the screen to landscape where the browser allows. Where it does not, the game draws itself sideways along the phone's long edge, so the player turns the phone to play.

The 4:3 play area, the 16:9 screen and the 8% bands are tuning values.

- **The starfield.** Behind everything in the play area, in the game and behind the menus, a sky of small stars replaces plain black. There are three depths. The far stars are many, tiny and dim. The near ones are few, a little larger and brighter. Each is a white with a hint of warm or cool, and twinkles at its own slow rate, so no two pulse together. The whole sky drifts slowly leftwards and a little down, the near stars faster than the far ones, which gives depth. Stars wrap round the edges, as the rocks do. They keep drifting and twinkling while the game is paused, as the frame's stars keep twinkling. However small the screen, a star is drawn at least a few pixels across, dimmed to match, so it never shimmers as it drifts. The stars stay small and dim, so the rocks, ship and bullets are always the brightest things in the play area. The numbers are in the tuning file.

### 3.1 The Frame Artwork

The frame looks like the printed plastic of a 1980s cabinet. It takes its spirit from classic cabinet artwork, never its images or names.

- **Background.** A starfield shading from deep purple at the top to midnight blue at the bottom. The stars twinkle gently.
- **Rings.** Eight thin, pale blue rings, like the rings of a planet seen at an angle, sweep round the play area from the upper left to the lower right. They glow brightest along part of each curve, like a streak. The gaps between them are uneven.
- **Rocks.** Twenty of our own rocks ride the rings, spaced evenly on the rings that show most, made from the game's real rock objects. They are small, and dusky violet, so they stay in the background and are not mistaken for rocks in play. Each drifts slowly round its ring, and slides out of sight behind the screen where the ring passes behind it. Rocks on bigger rings drift more slowly.
- **Ship.** A ship firing a laser joins the frame once the ship itself is designed.
- **The screen set into the plastic.** A bevelled edge runs round the play area, so the screen looks set into the cabinet. The plastic is lit from the upper left. The bottom and right slopes of the bevel catch the light, and the top and left slopes are in shadow. The plastic is slightly brighter towards the light.
- **Movement.** The artwork is mostly still, like printed panels, with gentle movement: twinkling stars and drifting rocks.

### 3.2 The Lettering

- **Letters.** S P A C E and S H A R D S are our own letters, drawn for this game: chunky, blocky capitals with cut corners, in a 1980s style. Each is a low-poly 3D object, leaning forward, with a single bevelled edge. The faces are gold and the sides and bevels dark amber. Each letter is turned slightly towards the play area, so its bevel shows.
- **Movement.** Because each letter is its own object, it can move:
    - **Fly in.** The letters fly in from the nearest side of the screen, one after another, and land with a small bounce. This happens while the player is told to get ready.
    - **Shake.** The letters shake sharply and settle, when the player's ship is destroyed.
    - **Recede.** The letters shrink away into the distance, one after another down each word, and come back.
    - **Pulse.** While the player plays, the letters swell and shrink very slowly. Each lags slightly behind the one above it, so a gentle wave runs down each word.

The colours, sizes, speeds, ring positions and rock placements are tuning values.

### 3.3 The Top and Bottom Bands

- **Top band:** LEVEL at the left, HIGH (the best score in the table) in the centre, and SCORE at the right. Each number rolls up on number wheels, like a mechanical counter. The high score rolls up with the player's score once they beat it.
- **Lives:** a row of small spinning ships above the right-hand word, one for each ship waiting.
- **Bottom band:** SHALLIGAMES and POWERED BY AI at the left, small and dim, and the version number, such as V0.1.0, at the right.
- ShalliGames is a made-up company name, presented as the game's maker.

## 4. The Shell

The shell is the menu and its screens, round the game. It is built so later games in the series can reuse it and swap only the game. Everything appears inside the 4:3 play area, with the arcade frame always on screen.

- **Behind the menu.** The game's own rocks drift slowly behind the menu, in every size and all three materials, wrapping round the edges just as in play. Now and then a saucer passes, blinking its morse silently.

- **Lettering.** All text uses the same chunky gold 3D letters as SPACE and SHARDS, with our own digits and symbols.
- **Menu:** START, HIGH SCORES, OPTIONS, CONTROLS and CREDITS. There is no EXIT: a browser game is left by closing its tab. The chosen item is full gold, pulses gently and tips towards the player so its bevel catches the light. The others are a dimmer amber and stay still.
- **Using the menus.** Click an item, or move with the up and down arrows and choose with Space or Return. All input goes through one input layer.
- **A way back.** Each screen goes back to the menu with Escape or a BACK item. The exceptions are READY PLAYER ONE, which lasts only while the letters fly in, and entering initials, which ends with the third letter or the END item.
- **Start.** START shows READY PLAYER ONE while the side letters fly in, then the game begins. Escape during the game pauses it.
- **High score table.** Ten places, each with three initials and a score. A player who makes the table enters three letters: the arrows change a letter, and Space or Return moves on, or the letters can be clicked. Before anyone plays, the table holds made-up scores from the ShalliGames team, from 50,000 down to 5,000. Scores are saved in the browser on this computer only, with no server.
- **Options:** SOUND ON or OFF, MUSIC ON or OFF, VOLUME from 0 to 10, and BACK. Left and right change the volume; choosing it steps it up, round to 0 after 10. The settings are saved in the browser.
- **Controls screen:** the keys and the mouse, and what each does, in two columns, then two tips: shoot every rock to clear the level, and what a saucer is worth. With more lines, the lines shrink and close up so the tips still clear BACK. On a phone it shows the touch controls instead.
- **Credits** scroll slowly upwards: the game's name, ShalliGames, Claude for programming and art, three.js, and a dedication to everyone who played games on a BBC Micro in the 1980s.
- **Attract mode.** A menu left untouched for 40 seconds goes to attract mode: the high scores and the credits take turns, with PRESS ANY KEY blinking. Any key or click returns to the menu.

Timings, sizes and colours are tuning values.

## 5. Play

### 5.1 The Ship and Controls

- The ship flies as in the classic game: it turns left and right, thrusts forwards, drifts in space and wraps round the edges.
- It has a top speed. With no thrust, a gentle drag lets it coast slowly to a halt.
- Controls: the left and right arrows turn, the up arrow thrusts, Space fires and Escape pauses.
- **The mouse** works alongside the keys. A left click on the play area fires. Holding the right button thrusts, and the browser's right-click menu never opens over the game. The wheel turns the ship: each click turns it 5 degrees, wheel down clockwise. Clicks stack up, to at most 30 degrees waiting, and the ship works through them at its usual turn speed. A few clicks give a fine nudge, and spinning the wheel keeps it turning. Wheel clicks made while paused, or while no ship is in play, are dropped.
- **Pause.** Escape pauses the game. Nothing moves, PAUSED shows in the frame's lettering in place of the level, and a pause menu shows in full-size lettering: CARRY ON, SOUND, MUSIC, VOLUME and QUIT. CARRY ON comes first, so a stray Return or Space carries on rather than quitting. Escape also carries on. The pause belongs to the shell, so later games get it too. A ship still flying in cannot be paused.
- The down arrow is a slow brake, not a sudden stop. This is a change from the classic game, which had none.
- The ship leans into its turns, rolling about its long axis.
- The ship crashes when any part of its outline touches a rock as drawn, not only its middle.
- A bullet hits a rock only where the rock is drawn, not anywhere inside a circle round it.
- Space fires a bullet from the ship's nose as it is pressed. Held down, it goes on firing, four shots a second; a tap always fires at once. A held left mouse button, or a held finger on the play area, does the same. Nothing fires while paused or while no ship is in play. Fire held while a ship flies in fires as soon as it is in play. After a pause, fire must be let go first, so the press that chose CARRY ON does not also shoot. Bullets fly a set distance and vanish at the play area's edge. Only four can be in flight at once, as in the classic game.

### 5.2 The Round

- The player has three ships, and gains one every 10,000 points. The waiting ships spin in the top band.
- **Flying in.** Each ship leaves the lives counter, turns to face its path, and flies nose first through the play area's top right corner into the middle. The handover from the frame to the play area is seamless.
- **Safe arrival.** For three seconds after it arrives, the ship cannot be hurt. A faint, faceted shell round it shows this, breathing gently, and fades away over the last second.
- Each level starts with large rocks drifting in from beyond the edges, away from the corner where the ship comes in. They start clear of each other, and bump even as they drift in, so rocks never overlap.
- **Clearing a level.** The ship flies a celebration lap round the screen, banking into the turn, while the new level's number shows and the frame's letters recede and come back. It then spirals into the middle, pointing up, ready to play, as the next level's rocks drift in. The ship stays in play: it does not go back to the frame.
- **Losing a ship.** The ship explodes in a white-hot flash with a shock ring, breaks into pieces, and throws bursts of sparks. The frame's letters shake. The rock it hit breaks, and still scores. The next ship flies in once the middle is clear; rocks near the middle are pushed gently away.
- **A level can always be finished.** A rock that stays wholly out of sight for a few seconds is steered back towards the middle, so a level never sticks with nothing left to shoot.
- **Game over.** After the last ship, GAME OVER shows, then the shell takes over: initials for a high score, then the menu.

The speeds, timings, counts and colours are tuning values.

## 6. Sound

Every sound is made in the browser as it plays, from tones and noise, as the sound chips of the classic machines made them. There are no sound files.

- **Shot:** the classic arcade "pew", a short square-wave tone whose pitch falls fast.
- **Rock hit:** a rumble, made of a low thump with deep noise over it. The bigger the rock, the deeper and longer the rumble. A hit that breaks the rock rumbles louder and longer than one that does not.
- **Ship explosion:** the longest and deepest rumble.
- **Music:** slow, mellow space music, made as it plays, so it is original and needs no licence. Soft pads drift through four chords in D minor, each swelling in as the last fades. Now and then a high chime rings out, like a distant star. Everything sits in a long echo, like open space. It plays quietly under the sound effects, on every screen.
- SOUND turns the sound effects on or off, and MUSIC the music. VOLUME sets how loud both are. All three can be changed from the options screen or the pause menu.
- Browsers allow sound only after the player presses a key or clicks, so sound starts with the first press.

Pitches, lengths and volumes are tuning values, confirmed by play-testing.

## 7. Levels

Each level brings something new, slowly, so the player learns one thing at a time.

- Each level starts with large rocks drifting in from beyond the edges.
- **A gentle start.** The first level has three rocks, one fewer than the classic game. Rocks drift at 70% of their full speed on level 1, 80% on level 2 and 90% on level 3, reaching full speed on level 4. A rock's pieces keep its pace.
- Rock materials arrive as the levels go up. Each new material's share grows over a few levels.
- A material always appears at least once on the level it arrives, so the player meets it.
- One extra rock comes every other level, up to a most.

| Level | Rocks | What arrives |
| --- | --- | --- |
| 1 | 3 | Grey rock only, as in the classic game. Rocks at 70% speed |
| 2 | 3 | Saucers. Rocks at 80% speed |
| 3 | 4 | Slate: brittle, takes one hit fewer, shatters straight into small pieces, half points. Rocks at 90% speed |
| 4 | 4 | Slate grows more common. Rocks at full speed |
| 5 | 5 | Iron: hard, takes one hit more, splits into two big pieces, so it takes an extra break, double points |
| 6 to 8 | 5 to 6 | Iron grows more common |
| 17 on | 11 | The most rocks a level starts with |

At full strength, about two in three rocks are grey, and slate and iron share the rest. The arrival levels, shares, rock counts and paces are tuning values, confirmed by play-testing.

## 8. Flying Saucers

A flying saucer is a rare, valuable visitor.

- Saucers come from level 2 on, one at a time, every 14 to 24 seconds of play while rocks remain.
- A saucer comes in past the left or right edge. It spins and flies smooth circles as it drifts across the screen, then leaves past the other edge if nobody shoots it. It takes about 12 seconds to cross.
- It does not wrap round, and it passes over the rocks.
- Shooting it scores 1000 points, ten small rocks' worth. The points show where it was hit.
- **It steers clear of the ship if it can.** It looks three seconds ahead. If its path would come near where the ship is heading, it slides the line it drifts along up or down, easing into and out of the slide. Its circles, speed and rhythm never change, so it always flies the same way. Once clear, it drifts gently back to its own line.
- If the ship and the saucer do touch, both are destroyed, and the saucer still scores. This mostly happens when the player flies at it: a ship charging straight at it can still catch it.
- It is always drawn in front of the rocks, never through them.
- It beeps a morse message, SHARDS, as its rim lights blink in time. The beep comes from its side of the screen.
- It does not shoot. Whether it should is a decision for later.

The timings, size, circles, dodging and score are tuning values, confirmed by play-testing.

## 9. Hyperspace

There is no hyperspace. The classic game had a button that jumped the ship to a random place, often into a rock. Space Shards leaves it out, because the player should have agency at all times, and a random jump takes it away.

## 10. The Phone Version

The game plays on phones, held sideways. It keeps its look.

- **The screen.** The play area stays 4:3. The frame takes the phone's shape, about 2:1, so the side panels widen. The top and bottom bands are just tall enough for their text.
- **The words.** SPACE and SHARDS stay full size, but stand close to the play area's edges. The outer part of each side panel is left clear for the thumbs.
- **Menus.** Each menu item sits on a raised button, in the frame's purple, with a lilac rim that turns gold when chosen. The items are bigger and further apart, so a finger can press them. A tap anywhere on an item's button counts, even beside its words.
- **Held upright,** the game asks the player to turn the phone sideways.
- **Controls.** They show only while a game is being played, in the outer bottom corners of the side panels. On a squarer phone they shrink to stay clear of the words.
    - **The stick,** under the right thumb: an arcade joystick, a gold ball on a steel shaft rising from a round base. It leans with the thumb and springs back when let go. A push is measured from where the thumb lands. A resting thumb does nothing.
    - **The stick aims.** The ship turns towards where the stick points, at its usual turn speed, easing as it lines up.
    - **Two ways to thrust, for play-testing,** chosen in OPTIONS or the pause menu as THRUST BUTTON or THRUST STICK. Every phone starts on THRUST BUTTON. In the pause menu it sits before QUIT, so it can be changed mid-game and takes effect when play carries on. The six pause buttons fit at full size. Once Steve has chosen, the other goes.
    - **Thrust button** (the first choice). The left thumb has two console buttons, set diagonally: a blue thrust button with chevrons above, and a gold fire button with a gunsight below. A thumb on a button presses it. A thumb in the gap between them, or lying across both, presses both. Rocking the thumb from one to the other moves the press with it.
    - **Thrust stick.** Pushing the stick to its edge thrusts, but only once the ship faces the way it is pushed. A hard push to a new direction turns the ship on the spot first, then moves it. A ring round the stick's base glows gold while it is pushed far enough. Where the phone allows it, a tick of vibration marks getting there. Android phones do. iPhones do not. The left thumb has one larger fire button.
    - **Gentler thrust.** A thumb cannot dab as lightly as a finger on a key. So on a phone, each thrust starts at 30% strength and builds to full over half a second. A quick dab gives a small push. A long hold flies as the keyboard does.
    - **Fire.** A press fires at once, and holding the button goes on firing, as Space does. Thrust lasts as long as it is held.
    - **No brake** on phones.
    - **Pause.** A tap on the top band, where the scores are, pauses. Another tap carries on. Leaving the game for another app also pauses it.
- **Full screen.** A tap asks the browser for full screen, held sideways, until it works. Browsers that refuse, such as Safari on iPhone, keep the page as it is.
- On a desktop, nothing changes.

## 11. Open Questions

These points are to be settled by play-testing or by later decisions.

- Whether three hits on a large rock feels good in play.
- Where the scores go, and what the bottom band holds.
- The words shown when the player is told to get ready. Classic machines said "PLAYER ONE READY" or "PLAYER 1".
- When the letters recede during play, for example between levels.
- Whether bullets wrap round the edges, as in the classic game. The prototype removes them at the edge.
- Whether saucers shoot at the ship.

Each answer is recorded in this document when it is decided.
