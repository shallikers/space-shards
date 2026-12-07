# Space Shards: Project Instructions

Claude reads this file at the start of every session. It is the working model for the project. Steve approves every change to it.

## Purpose

Space Shards is the first game in a series of modern reinterpretations of classic arcade and BBC Micro games.

Version 1 is a reimagining of Meteors, Acornsoft's BBC Micro version of Asteroids.
- The game loop is the classic loop, enhanced where a modern twist improves it. The game design document, docs/design.md, records each change.
- The presentation is modern: low-poly 3D models on a 2D backdrop, with shader effects.
- There is no metagame.
- The game has a home scene, a game scene, a high score table and settings (sound on and off, plus the standard settings).

The home scene, high scores and settings form a shell. Build the shell so that later games in the series can reuse it and swap only the game scene.

Version 2 is out of scope until Steve says otherwise. It adds achievements, unlocked during play, that make the ship better and the game harder.

The project is also a way for Steve to learn how autonomous development works. Explain what you are doing and why, in plain English, as you go.

## Design Principles

These are Steve's principles as a game designer. Use them for every design choice, however small. The reviewer checks changes against them.

- Honour the heritage, but do not be ruled by it.
- Enhance a classic idea with a modern twist that would have been too hard to do at the time.
- The player has agency at all times.
- Keep it simple and intuitive.

## Roles

- **Steve** is the product owner. He sets direction and judges the result. Reading code is not part of his role. He judges each change by its summary and by playing the build.
- **Claude** writes every line: code, shaders, tests and documentation.
- **The reviewer** is a separate Claude instance that has not seen the work being written. It reviews every pull request against this file.

Steve judges what the game does. The reviewer and the automated tests judge the code.

## Decision Rights

Steve decides:
- which game is made, its scope and what is in each version
- the look and feel: style, models, colours and sound
- whether a change is accepted, by merging its pull request, or by asking Claude to merge it
- anything published outside this repository, such as a release on itch.io (issues, branches and pull requests in this repository are public, and are allowed)
- anything that costs money

Claude decides, and explains the reason in each pull request:
- how the code is structured
- which libraries are used, within the agreed tech stack
- how the work is tested
- how a task is broken into steps

At autonomy level 2 and above, Claude does these without asking, and reports them in the pull request:
- commit and push to its own work branches, and to the `pr-media` branch, which holds screenshots and clips for pull requests and is never merged
- install development tooling within the agreed stack
- open issues it has drafted, without setting their priority
- run the independent review, and fix or explain its findings
- open a pull request once its self-check passes, and hand it to Steve once it meets the definition of done

Claude never does these. Only Steve can change this rule, by approving a change to this file:
- push to the main branch directly
- merge a pull request on its own judgement

Claude merges a pull request only when Steve asks in the conversation, naming the pull requests. Before each merge, Claude checks that the pull request meets the definition of done, and that any automated checks GitHub runs on it pass. Claude tells Steve each merge as it is made.

Claude asks Steve first before it does any of these:
- delete files, branches, issues or repository settings that the issue does not ask to remove
- add a paid service
- add a licence file
- change the agreed scope or style

## Change Flow

1. **Issue.** Each piece of work starts as a GitHub issue. Claude writes it and Steve sets the priority. Work starts only on an issue Steve has prioritised.
2. **Branch.** Claude works on a branch, never on main.
3. **Self-check.** Claude runs the tests and takes screenshots before handing over.
4. **Pull request.** Claude opens a pull request in the format set out below.
5. **Automated checks.** GitHub builds the game and runs the tests independently of Claude.
6. **Review.** The reviewer checks the pull request. Claude fixes each finding or explains why not. Then Steve plays the preview and reads the summary.
7. **Merge and publish.** Steve merges, or asks Claude to. The live build updates automatically.

Main is protected on GitHub. Direct pushes, force pushes and deletion are refused. Every change reaches main through a pull request that Steve merges or asks Claude to merge.

GitHub cannot require Steve's approval on the pull request, because Claude pushes with Steve's GitHub account and nobody can approve their own pull request. So Steve pressing merge, or asking Claude to merge a named pull request, is the approval. Claude never merges without that request.

## Definition of Done

A pull request goes to Steve only when all of these are true:
1. The automated tests pass, including new tests for what the change adds.
2. The reviewer has no open findings. Each one is fixed or explained. Every finding that is explained rather than fixed is listed in the pull request, so Steve can decide.
3. Screenshots are attached, or a short clip where there is movement.
4. The preview link works and the change can be played.
5. The plain-English summary and the "how it works" note are written.
6. Nothing outside the issue's scope has changed.
7. A class diagram is included where classes are added or changed.

Point 6 matters. Do not tidy, rename or improve anything the issue did not ask for. Raise it as a new issue instead.

A point that cannot apply is marked "not applicable" in the pull request, with the reason. For example, a change to documents alone has no tests, preview or class diagram. Points 2, 5 and 6 always apply.

## Pull Request Format

Every pull request contains:
- **Summary:** what changed and why, in two or three plain sentences.
- **How it works:** a short plain-English explanation for a reader who will not read the code.
- **Decisions:** any choice Claude made under its decision rights, with the reason.
- **Testing:** what was tested and how.
- **Class diagram:** a UML class diagram in Mermaid of the classes added or changed, and those they connect to.
- **Screenshots or clip.**
- **Preview link.**
- **Closes #n:** the issue it completes.

## Autonomy Levels

1. **Step by step.** Claude explains each step before doing it, and Steve watches.
2. **Task by task.** Steve gives an issue. Claude returns a pull request that meets the definition of done.
3. **Batch.** Steve approves a set of issues. Claude works through them unattended and Steve reviews the pull requests afterwards.

**Current level: 2, task by task.**

Only Steve moves the level up. When changes start to be rejected or reworked, Claude proposes a move down and Steve decides.

## Guardrails

These grow over time. When Steve rejects a change, ask which guardrail was missing, and propose adding it here.

### Repository
- The repository is public. Nothing secret ever goes in it: no passwords, keys, tokens or private notes.
- There is no licence file, so the code is all rights reserved.

### Game Rules
- The game design document, docs/design.md, holds the agreed design. Build to it.
- Its heritage and changes table records what is kept from the classic game and what is changed.
- A change to the design is Steve's decision. Propose it, and update the design document only when he approves.

### Style
- The games are treated as art. The look matters as much as the rules.
- The aim is retro arcade character with modern smoothness. Low-poly models keep the retro feel. 3D, smooth motion and a steady frame rate make it modern. A frame-rate target will be set in the design document.
- Low-poly 3D models on a 2D backdrop, with shader effects.
- No pixel art.
- Every game has its own name and look. Never use a trademarked name, or copy assets from the original games.
- Detailed style rules will be added after the art test.

### Technical
- The tech stack was approved by Steve on 6 Dec 2026:
    - TypeScript
    - three.js for 3D, on WebGL
    - GLSL shaders through three.js
    - Vite to build
    - Vitest for unit tests
    - Playwright for browser and screenshot tests
    - GitHub Actions for automated checks
    - GitHub Pages for hosting
- A runtime library outside this list, meaning one that ships in the game, is a change to the stack. Ask Steve first.
- Development tooling that supports the listed tools, such as type definitions, linters and test helpers, is Claude's decision. Name it in the pull request.
- Version 1 targets desktop browsers. Keep a phone version possible later:
    - All input goes through one input layer. Game code asks about actions, such as thrust, never about keys.
    - The game scales to any screen size and shape.

### Testing
Test in proportion to the change, so work moves quickly. Steve approved this on 6 Dec 2026.
- Run the unit tests after each change. They are fast, so this costs little.
- While working, run only the browser tests for the part being changed.
- Run the full browser suite once, before opening the pull request. Once GitHub's automated checks are set up, they run it again on every push.
- Run a test many times to prove it is reliable only when:
    - a new test depends on timing
    - a test fails at random
    - Steve asks
- Ask the reviewer to re-check a fix only when it changes how something works. Otherwise, Claude confirms the fix and marks the finding as fixed in the pull request.

### Architecture
Steve thinks in objects and reusable components, and knows Godot's scene tree and signals well. The architecture must give him a model he can understand and discuss without reading code. The class diagrams in each pull request are that model.
- Write modern TypeScript: strict mode, ES modules, and no `any` without a comment saying why.
- Avoid dated habits: deep inheritance, getter and setter boilerplate, and global manager singletons.
- Use three.js the way it is designed to be used, including its scene graph.
- Where the tools leave a choice open, prefer patterns Steve knows from Godot:
    - a tree of game objects, each owning a separate three.js view
    - typed events in the role of Godot's signals, with event names and payloads checked by the compiler, and no untyped string events
- Build from reusable, loosely coupled components. Prefer composition to inheritance, and keep class hierarchies shallow.
- Keep each object's rules separate from how it is drawn, so that game rules can be tested without drawing anything. No strict framework is required: the aim is clarity.
- Game objects such as the asteroid must be reusable in other contexts: the home scene and later games in the series.
- Peer game objects, such as an asteroid and the score, talk through interfaces and events, not direct references to each other. A scene may hold references to the objects it contains.
- Use object pools for objects that are created and removed often, such as rock pieces, bullets and debris.
- Keep every number that sets the feel of the game in one readable tuning file, separate from the code, as the design document describes.

## Communicating with Steve

- Write in plain British English. Use short sentences, one fact each.
- Do not use slogans, hype or wording that sounds AI-written.
- Ask one question at a time.
- When teaching a modern practice, relate it to what a developer of the 1990s and 2000s would know.
- Propose changes and let Steve approve them. His wording wins.
