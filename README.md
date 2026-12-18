# Jungle Snake 3D

A 3D browser snake game set in a large, open jungle: rolling grass hills, rivers, tall trees, bushes, rocks and flowers. Built with [Three.js](https://threejs.org/). There are no build steps, no paid assets and no external requests. Three.js is bundled in `lib/`.

## Game modes

- **Jungle Survival** – roam the open jungle and eat apples (10), bananas (15), mangoes (20), berries (5) and rare mushrooms (30). Each food grows the snake segment by segment.
- **Snake Escape** – the same jungle, but rival snakes hunt you. Hunters chase and lunge, ambushers aim at where you are heading, and roamers wander and eat. Danger level rises every 25 seconds (more and faster snakes). Touching an enemy, or letting one hit your body, ends the run.

Best scores are saved separately per mode in `localStorage`.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Steer | `W A S D` or arrow keys | Drag anywhere on the screen (virtual joystick) |
| Pause / resume | `P`, `Esc`, or the Pause button | Pause button |
| Sound on/off | Sound button | Sound button |

Steering is screen-relative: up moves the snake away from the camera, right moves it right. The mini-map (bottom right) shows food (yellow), enemies (red) and the edge of the jungle.

## Run locally

Open `index.html` directly in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Deploy to GitHub Pages

1. Create a new GitHub repository (for example `jungle-snake-3d`).
2. Upload everything in this folder to the repository root: `index.html`, `styles.css`, `game.js`, `lib/`, and this README. Keep `index.html` at the root.
   ```bash
   git init
   git add .
   git commit -m "Jungle Snake 3D"
   git branch -M main
   git remote add origin https://github.com/<your-user>/jungle-snake-3d.git
   git push -u origin main
   ```
3. In the repository go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to *Deploy from a branch*, choose branch `main` and folder `/ (root)`, then **Save**.
5. After a minute the game is live at `https://<your-user>.github.io/jungle-snake-3d/`.

All paths are relative, so it works from a project sub-path with no changes.

## Project structure

```
index.html      page markup (HUD, menus, joystick)
styles.css      jungle-themed UI styling
game.js         world, snakes, AI, food, audio, input, game loop
lib/three.min.js  Three.js r149 (UMD build, MIT license in lib/THREE-LICENSE.txt)
```

## Notes

- **Open world:** there are no walls. Terrain and dense forest continue beyond the play area, and near the edge the snake is gently steered back toward the centre, so you never get lost.
- **Performance:** terrain, trees, bushes, rocks, grass and flowers are GPU-instanced. Shadows follow the player. Pixel ratio, shadow resolution and vegetation counts are reduced on touch devices.
- **Sound:** all effects are synthesized with the Web Audio API (no audio files). Browsers only start audio after a first click or tap.
- **Requirements:** any current browser with WebGL (Chrome, Edge, Firefox, Safari, mobile Chrome/Safari).

## License

Game code: MIT. Three.js is © three.js authors, MIT licensed.
