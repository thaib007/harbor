# Harbor

One-click `gm` and `ai` replies on X. No xAI key.

## Install

1. Clone or download this repo.
2. Copy `secrets.example.js` to `secrets.js`.
3. Put your own [llm7](https://llm7.io) key in `HARBOR_LLM7_KEY`. Leave it empty to use the free backups only.
4. Open `chrome://extensions`.
5. Turn on Developer mode.
6. Click Load unpacked and choose this folder.
7. Allow the site permissions if Chrome asks, then refresh the X tab.

On each post, two orange buttons sit on the right of the action bar. One click writes a short reply and presses Post.

Open the Harbor toolbar icon to set a temporary comment style. Edit `prompt.js` for the default voice, then reload the extension.

Nothing is posted if the reply box does not accept the text.

`secrets.js` stays on your machine. Do not commit it.
