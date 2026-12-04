# Mood

Made by Shikaku. Shared here by Jade Lebeau.

A SillyTavern extension that displays the character's current emotional state as
an icon next to their name. The model reports its mood via a hidden `[MOOD:label]`
tag at the end of each reply, which the extension strips from the visible message
and turns into an emoji or image indicator.

## Quick Install:

1. In SillyTavern, open **Extensions → Install extension**
2. Paste this URL: `https://github.com/jdstarcat/st-mood`

## Features

- Per-message mood indicator (emoji **or** custom image) beside the character name
- Fully configurable mood list — label, display name, and icon
- Custom image support: use an emoji, a full image URL, or a local file dropped in
  the `images/` folder
- Adjustable icon and text size
- Mood persists across the chat and carries forward when a reply omits the tag

## Installation

Install via SillyTavern's **Extensions → Install Extension** using this repo's URL,
or clone it into:

```
SillyTavern/public/scripts/extensions/third-party/st-mood/
```

## Usage

Open **Extensions → Mood** to configure. Each mood row has three fields:

- **Icon** — an emoji (e.g. `😏`), a full image URL (e.g.
  `https://example.com/happy.png`), or a path relative to the extension folder
  (e.g. `images/happy.png`)
- **Label** — the token the model uses in its `[MOOD:label]` tag
- **Display name** — the text shown next to the icon

Use `{mood_list}` in the **Instruction** field to control where the available mood
labels are inserted into the prompt sent to the model.

## Custom images

Drop your own image files into the `images/` folder and reference them as
`images/yourfile.png` in a mood's icon field, or paste any image URL directly. The
`images/` folder ships empty — your images are not tracked by git.

## Works with

- **[Autonomous Wake](https://github.com/jdstarcat/st-autonomous-wake)** and **[Unprompted Messages](https://github.com/jdstarcat/st-unprompted)**: messages the character sends on their own get a mood too.

## License

BSD 3-Clause. See [LICENSE.txt](LICENSE.txt).
