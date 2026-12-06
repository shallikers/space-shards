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
| Destruction | The rock vanishes | The smallest rocks burst into debris that fades out |
| Graphics | Vector or bitmap | Low-poly 3D on a 2D backdrop, with shader effects |
| Flying saucers | Saucers cross the screen in straight lines and shoot | Saucers spin and fly smooth circles as they drift across, beeping a morse message as their lights blink. They do not shoot. They are worth a lot, and leave if not hit |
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

### 2.2 Structure

A rock is built from its own pieces. The pieces are cut in advance and fitted back together, so the rock can physically fall apart.

- A large rock is made of medium pieces. Each medium piece is made of small pieces.
- The pieces' faces match exactly, because they were cut from the same shape.
- When a rock splits, its pieces leave it and join the scene as rocks in their own right.
- The fault lines between pieces can be shown on the surface, as fine cracks.

This structure is a tree of game objects, in the way Steve knows from Godot.

### 2.3 Size Bands

Every piece falls into one of three size bands: large, medium or small. The player can always tell which band a rock is in.

- The size of each band stays within a predictable range.
- The number of pieces a rock breaks into varies.
- The starting values are two or three medium pieces from a large rock, and two to four small pieces from a medium rock.
- Scores are set by size band, as in the classic game.

The piece counts, size ranges and scores are tuning values, confirmed by play-testing.

### 2.4 Hits

Larger rocks take more hits to split. Each hit shows the player progress towards the split.

| Size | Hits to split | First hit | Second hit | Third hit |
| --- | --- | --- | --- | --- |
| Large | 3 | The main fault line becomes visible | The cracks glow brighter | The rock splits |
| Medium | 2 | Its cracks become visible | The rock splits | Not applicable |
| Small | 1 | The rock bursts into debris | Not applicable | Not applicable |

A piece that breaks away starts fresh. A medium piece from a large rock needs its own two hits, and its cracks stay hidden until it is first hit. This is a starting assumption, to be confirmed by play-testing.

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

### 2.7 Tuning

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

### 3.1 The Frame Artwork

The frame looks like the printed plastic of a 1980s cabinet. It takes its spirit from classic cabinet artwork, never its images or names.

- **Background.** A starfield shading from deep purple at the top to midnight blue at the bottom. The stars twinkle gently.
- **Rings.** Eight thin, pale blue rings, like the rings of a planet seen at an angle, sweep round the play area from the upper left to the lower right. They glow brightest along part of each curve, like a streak. The gaps between them are uneven.
- **Rocks.** Six of our own rocks ride the rings, made from the game's real rock objects. They are small, and dusky violet, so they stay in the background and are not mistaken for rocks in play. Each drifts slowly round its ring, and slides out of sight behind the screen where the ring passes behind it. Rocks on bigger rings drift more slowly.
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

## 4. Sound

Every sound is made in the browser as it plays, from tones and noise, as the sound chips of the classic machines made them. There are no sound files.

- **Shot:** the classic arcade "pew", a short square-wave tone whose pitch falls fast.
- **Rock hit:** a rumble, made of a low thump with deep noise over it. The bigger the rock, the deeper and longer the rumble. A hit that breaks the rock rumbles louder and longer than one that does not.
- **Ship explosion:** the longest and deepest rumble.
- **Music:** slow, mellow space music, made as it plays, so it is original and needs no licence. Soft pads drift through four chords in D minor, each swelling in as the last fades. Now and then a high chime rings out, like a distant star. Everything sits in a long echo, like open space. It plays quietly under the sound effects, on every screen.
- The SOUND ON/OFF setting turns every sound, and the music, on or off at once.
- Browsers allow sound only after the player presses a key or clicks, so sound starts with the first press.

Pitches, lengths and volumes are tuning values, confirmed by play-testing.

## 5. Levels

Each level brings something new, slowly, so the player learns one thing at a time.

- Each level starts with large rocks drifting in from beyond the edges.
- Rock materials arrive as the levels go up. Each new material's share grows over a few levels.
- A material always appears at least once on the level it arrives, so the player meets it.
- One extra rock comes every other level, up to a most.

| Level | Rocks | What arrives |
| --- | --- | --- |
| 1 | 4 | Grey rock only, as in the classic game |
| 2 | 4 | |
| 3 | 5 | Slate: brittle, takes one hit fewer, shatters straight into small pieces, half points |
| 4 | 5 | Slate grows more common |
| 5 | 6 | Iron: hard, takes one hit more, splits into two big pieces, so it takes an extra break, double points |
| 6 to 8 | 6 to 7 | Iron grows more common |
| 15 on | 11 | The most rocks a level starts with |

At full strength, about two in three rocks are grey, and slate and iron share the rest. The arrival levels, shares and rock counts are tuning values, confirmed by play-testing.

## 6. Flying Saucers

A flying saucer is a rare, valuable visitor.

- Saucers come from level 2 on, one at a time, every 14 to 24 seconds of play while rocks remain.
- A saucer comes in past the left or right edge. It spins and flies smooth circles as it drifts across the screen, then leaves past the other edge if nobody shoots it. It takes about 12 seconds to cross.
- It does not wrap round, and it passes over the rocks.
- Shooting it scores 1000 points, ten small rocks' worth. The points show where it was hit.
- The ship ramming it destroys both, and the saucer still scores.
- It beeps a morse message, SHARDS, as its rim lights blink in time. The beep comes from its side of the screen.
- It does not shoot. Whether it should is a decision for later.

The timings, size, circles and score are tuning values, confirmed by play-testing.

## 7. Hyperspace

There is no hyperspace. The classic game had a button that jumped the ship to a random place, often into a rock. Space Shards leaves it out, because the player should have agency at all times, and a random jump takes it away.

## 8. Open Questions

These points are to be settled by play-testing or by later decisions.

- How the fault lines look when they are hidden: invisible, or faint cracks from the start.
- Whether three hits on a large rock feels good in play.
- Proposed by Claude, not yet decided: a glowing or crystalline look for the cut faces inside a rock.
- Where the scores go, and what the bottom band holds.
- The words shown when the player is told to get ready. Classic machines said "PLAYER ONE READY" or "PLAYER 1".
- When the letters recede during play, for example between levels.
- Whether saucers shoot at the ship.

Each answer is recorded in this document when it is decided.
