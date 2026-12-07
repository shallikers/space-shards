# space-shards
A low-poly reimagining of a BBC Micro classic

## Publishing to itch.io

The game is published to itch.io from GitHub, by hand. Nothing publishes on its own.

1. On GitHub, open **Actions**, then **Publish to itch.io**.
2. Press **Run workflow**. Choose the branch and the page, then press the green **Run workflow** button.
3. GitHub installs the game, runs the unit tests and builds it. If a test fails, nothing is published.
4. butler, itch.io's upload tool, uploads the build to the page's `html5` channel. It replaces the previous upload, and labels it with the version from `package.json` and the commit, such as `0.2.0 (abc1234)`.

The pages:
- **draft**: <https://shallikers.itch.io/space-shards-phone-test>, for trying a build on a phone before it goes public. Any branch can be published here, as often as needed.
- **public**: <https://shallikers.itch.io/space-shards>, the page players see. It takes builds from main only. A run on another branch, or of the version the page has now, stops before uploading. So raise the version in `package.json` for each public release; it only ever goes up. These checks live in the workflow: they guard against mistakes, not against someone who can push to the repository.

### Set up once

- Create an API key on itch.io: **Settings**, **API keys**, **Generate new API key**.
- Save it on GitHub as an Actions secret named `BUTLER_API_KEY`: the repository's **Settings**, **Secrets and variables**, **Actions**, **New repository secret**. The key is a password for the itch.io account. It never goes in the repository.
- After the first upload to a page, open the page's **Edit game** on itch.io. Tick **This file will be played in the browser** on the new upload, called `html5`. Delete the older, hand-uploaded files, so only the `html5` upload is left. Later uploads replace it and keep the setting.
