# Sky Bliss Container Line

Marketing site built around one continuous 3D logistics world. React, TypeScript, Vite, Tailwind CSS and Three.js.

## Commands

- `npm run dev` starts the site locally
- `npm run build` type-checks, builds and prerenders to `dist/`
- `npm run preview` serves the built site
- `npm run lint` runs the linter

## Settings

Set these in `.env` (see `.env.example`), then rebuild.

- `VITE_SITE_URL`: public address, used for social sharing images
- `VITE_ENQUIRY_ENDPOINT`: form service that accepts a JSON POST. While empty, the contact and tracking forms open a ready-to-send email
- `VITE_API_URL`: booking backend (see `../backend/README.md`). While empty, booking is hidden and tracking sends a status request

## Where things are

- `src/content.ts`: all repeated copy, services, ports, routes and links
- `src/world/shots.ts`: camera framing and on-screen markers for each scene
- `src/world/models/`: 3D models, generated in code, so there are no model files to license or download
- `src/world/journey.ts`: maps scrolling to the camera
- `src/index.css`: colours, type and layout
- `public/scenes/`: still images shown when WebGL is unavailable
