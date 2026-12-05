<p align="center">
  <img src="icons/icon128.png" alt="Harbor" width="96">
</p>

<h1 align="center">Harbor</h1>

<p align="center">
  Short replies on X, in your voice.<br>
  Lime <b>gm</b> and <b>ai</b> buttons on every post, and a side panel to change how they sound.
</p>

<p align="center">
  <img alt="Chrome extension" src="https://img.shields.io/badge/Chrome-MV3-111111?style=flat-square&logo=googlechrome&logoColor=d6ee7a">
  <img alt="Harbor 3.1.3" src="https://img.shields.io/badge/Harbor-3.1.3-d6ee7a?style=flat-square&labelColor=111111">
</p>

Harbor is an unpacked Chrome extension. It reads the post you clicked, writes a short reply, puts that line in X's own reply box, and presses Post only after the line is actually there.

No xAI key. No password. The home "What's happening" box is left alone.

## What you can change

Click the Harbor icon. The side panel is where the reply is set up.

| Section | What it does |
| --- | --- |
| Buttons | Show or hide `gm` and `ai`. Optionally keep `gm` only on morning, night, and coffee posts. |
| Voice | Tone: Casual, Funny, Warm, or Straight. Length: one line or two. Language: English, Bangla, or the language of the post. |
| Extra | Your own note for the next replies. Empty save returns the default voice. |

The default voice lives in `prompt.js`. It stays short, casual, and specific to the post. Reload Harbor after you edit that file.

## On a post

1. Two lime buttons sit at the right of the action bar.
2. `gm` is for a morning or start-of-day post. `ai` answers what the post actually says.
3. The toast says `Likhchi...` while the line is written.
4. Harbor opens that post's reply box, inserts the line, and presses Post.
5. If the box does not take the text, nothing is posted.

## Install

1. Clone or download this repo.
2. Copy `secrets.example.js` to `secrets.js`.
3. Put your own [llm7](https://llm7.io) key in `HARBOR_LLM7_KEY`. Leave it empty to use the free backups only.
4. Open `chrome://extensions`.
5. Turn on Developer mode.
6. Click **Load unpacked** and choose this folder.
7. Allow the site and side panel permissions if Chrome asks.
8. Open X and refresh the tab. Click the Harbor icon to open the panel.

Chrome 138 or newer.

## Your key stays local

`secrets.js` is gitignored. Do not commit it. Anyone who clones Harbor copies `secrets.example.js` and adds their own key.

If the key is missing or busy, Harbor tries the free backups. A busy reply is not shown as a long wait. The click simply moves on, or stops with nothing posted.

## After an update

Reload Harbor on `chrome://extensions`, then refresh the X tab. An old X tab keeps the previous buttons until that refresh.
