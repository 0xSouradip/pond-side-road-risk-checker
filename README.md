# Pond-side Road Risk Checker

A classic, engineering-handbook-style web application that helps villagers, volunteers, and local officials screen pond-side roads for cracking or bank collapse risk.

## Features

- **Home**: Overview, three-step guide (*Observe*, *Enter*, *Get Result*), and an SVG cross-section of a village road, bank, and pond.
- **Check Road**: Location name, date, optional photo with client-side compression and preview, and 8 required field questions with help text, slope drawings, and flexible vs. rigid pavement diagrams.
- **Result**: Risk level (`Low`, `Medium`, `High`), score out of `19`, list of points-contributing reasons, suggested next steps, safety notice, and **Save** / **Print** buttons.
- **Saved Reports**: List, view, and delete reports stored in browser `localStorage` with a confirmation prompt before deletion and storage-full handling.
- **How It Works & About**: Full scoring table, override rule (`Wide cracks or sinking` = `High`), limitations, and project purpose.

## Running Locally

Open `index.html` in a browser or serve the folder with any static HTTP server:

```bash
npx serve .
```
