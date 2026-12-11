# Pranav — Portfolio

## Edit content (CMS)

```bash
python3 server.py
```

- Site: http://localhost:5173
- CMS:  http://localhost:5173/admin

Edits preview live on the right. **Save** (⌘S) writes `content/content.json`; the previous
version is kept in `content/backups/` (last 30).

| CMS section     | Controls                                                         |
|-----------------|------------------------------------------------------------------|
| Site settings   | Name, email, resume PDF, footer                                   |
| Hero            | Headline, intro, click-hint, speech bubbles                       |
| About · Journey | Timeline cards (+ trophy toggle)                                  |
| Projects        | Card + full case study for every project (one shared template)   |
| Services        | Cards + artwork                                                   |
| Numbers         | Stats (whole numbers count up)                                    |
| Contact         | Copy around the form                                             |
| Playground      | Gallery tiles, tags (= filter chips), tiles per page              |
| Assets          | Upload / delete files (uploads go to `assets/uploads/`)          |

### Projects
- **Published** → card links to `project.html?id=<id>` (case study).
- **Coming soon** → card shows a “still in the oven” toast.
- **Draft** → hidden everywhere.
- **Featured** → also shown in *Selected Works* on the home page.
- Case study = sections → blocks: paragraphs, bullet list, numbered steps, pull quote, gallery
  (1 image = full width, 2 = side by side, 3 = full + pair).

SVG artwork is inlined at runtime so its hover animations keep working.

## Deploy
The site is static. Upload everything **except** `server.py`, `admin/` and `content/backups/`
to any static host (Netlify, Vercel, GitHub Pages…). The CMS only runs locally.
