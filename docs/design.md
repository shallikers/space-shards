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
| Rock motion | Constant drift | Each hit knocks the rock away. It then eases back to its drift speed |
| Rock spin | Flat, or none | Full 3D tumble, sped up by each hit, easing back to a gentle rest spin |
| Rock appearance | Fixed outlines | Every rock generated from a seed, so no two are the same |
| Destruction | The rock vanishes | The smallest rocks burst into debris that fades out |
| Graphics | Vector or bitmap | Low-poly 3D on a 2D backdrop, with shader effects |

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
- The frame is a coloured pattern, possibly purple. It shows pictures of our own rocks and of a ship firing a laser, made from the game's own models. Its design is worked out later, in the art test.
- The screen scales to fit any window, keeping its shape. Any space left over is black.
- The game is always shown in landscape. On a phone, it locks the screen to landscape where the browser allows. Where it does not, the game draws itself sideways along the phone's long edge, so the player turns the phone to play.

The 4:3 play area, the 16:9 screen and the 8% bands are tuning values.

## 4. Open Questions

These points are to be settled by play-testing or by later decisions.

- How the fault lines look when they are hidden: invisible, or faint cracks from the start.
- Whether three hits on a large rock feels good in play.
- Proposed by Claude, not yet decided: a glowing or crystalline look for the cut faces inside a rock.
- Where the scores go, and what the bottom band holds.
- The frame's pattern, colours and lettering style, to be settled in the art test.

Each answer is recorded in this document when it is decided.
