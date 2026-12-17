# Love Tree — Interactive Romantic Page

An interactive HTML5 Canvas & CSS Love Tree experience ready to deploy directly on **GitHub Pages** with zero build tools or dependencies.

## Features

- **Tap-to-Start Heart Seed**: Clicking the pulsing heart drops the seed, draws the ground line, grows an organic tree, and blooms a heart-shaped canopy of colorful hearts.
- **Typewriter Love Letter**: Reveals a personalized message character by character with natural pacing.
- **Live Relationship Counter**: Counts days, hours, minutes, and seconds live since **April 7, 2025** (`7-4-2025`).
- **Audio Ready**: Plays a built-in warm romantic piano melody automatically, or automatically switches to your MP3 track (e.g. *Amr Diab – Tamally Maak*) when placed at `assets/song.mp3`.
- **Interactive Extras**: Floating heart petals, cursor/touch heart trail, click-on-tree heart bursts, Play/Mute toggle, Replay button, and full mobile + desktop responsiveness.

## Adding Amr Diab MP3 (Optional)

1. Save your MP3 file (e.g. *Amr Diab – Tamally Maak*) as `song.mp3`.
2. Put it inside the `assets/` folder (`assets/song.mp3`).
3. If you choose a different song, update `music.title` in `config.js`.

If `assets/song.mp3` is not present, the built-in romantic piano melody plays automatically so the page always works out of the box.

## Customizing Text, Date, or Colors

Open `config.js` in any text editor and update:
- `recipientName` (currently `"Farida"`)
- `startDate` (currently `2025-04-07`)
- `timerLabel` (`"Together since"`)
- `letter.titlePrefix`, `letter.paragraphs`, `letter.signature`
- `theme` colors

## Deploying on GitHub Pages (1 Minute)

1. Create a new **public** repository on GitHub (for example, `love-tree`).
2. Upload all files from this folder (`index.html`, `style.css`, `config.js`, `audio.js`, `tree.js`, `main.js`, and `assets/`).
3. On GitHub, go to **Settings → Pages**.
4. Under **Build and deployment → Source**, choose **Deploy from a branch**.
5. Select `main` branch and `/ (root)` folder, then click **Save**.
6. Wait ~30 seconds and open your live link: `https://<your-username>.github.io/<repo-name>/`
