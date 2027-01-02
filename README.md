![Social preview banner for ContinueTab](docs/assets/social-card.png)

# ContinueTab

[![GitHub stars](https://img.shields.io/github/stars/RedKaiser505/ContinueTab?style=social)](https://github.com/RedKaiser505/ContinueTab/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/RedKaiser505/ContinueTab)](https://github.com/RedKaiser505/ContinueTab/commits/main)
[![Top language](https://img.shields.io/github/languages/top/RedKaiser505/ContinueTab)](https://github.com/RedKaiser505/ContinueTab)

ContinueTab is a local-first media progress tracker and session snapshot app. It keeps a library of videos, podcasts, lectures, and streams, records timestamped notes, captures groups of open media timelines, and lets you restore or share those sessions later.

This repository is a web app prototype rather than a browser extension or a live browser-tab integration. The media tabs, playback positions, and snapshots it demonstrates are managed in the app; state is persisted in browser `localStorage` and can be exported or imported as JSON.

## Table of Contents

- [What It Does](#what-it-does)
- [How It Compares](#how-it-compares)
- [Features](#features)
- [Screenshots](#screenshots)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Available Scripts](#available-scripts)
- [Environment Variables](#environment-variables)
- [Contributing](#contributing)
- [License](#license)

## What It Does

- Track playback progress for YouTube, Vimeo, Twitch, Spotify, SoundCloud, and direct web media.
- Save exact resume links and timestamped notes for later use.
- Organize timelines into collections and filter them by platform, tags, status, or title.
- Capture a named snapshot of multiple media tabs, then restore the snapshot when you return.
- Export and import media libraries and snapshots as JSON, with a merge preview for incoming data.
- Persist work locally in the browser and keep it under the user's control.

## How It Compares

ContinueTab combines ideas from two categories:

| Alternative | What it does well | Where ContinueTab differs |
| --- | --- | --- |
| [OneTab](https://www.one-tab.com/) | Collapses browser tabs and saves them as a compact list | ContinueTab focuses on media playback position and timestamped notes, then preserves the exact session context instead of only saving URLs |
| [Session Buddy](https://sessionbuddy.com/) | Saves, restores, and manages browser sessions | ContinueTab is oriented around media timelines and progress, with collections, resume links, and timestamp notes |
| [Tab Session Manager](https://github.com/sienori/Tab-Session-Manager) | Restores browser tabs and window layouts | ContinueTab provides portable JSON snapshots and media-specific features, but is not currently an automatic browser-session extension |
| [Toby](https://www.gettoby.com/) | Organizes browser tabs into visual collections | ContinueTab records playback state and timestamped context rather than acting as a general bookmark or visual tab organizer |

The closest competitors save or restore tab groups. ContinueTab is more specifically designed for people who return to the same videos, podcasts, and courses and need to recover both **where they stopped** and **why they saved the item**.

## Features

- **Media Progress Continuity**: Resume saved media at the exact timestamp instead of starting over.
- **Timestamped Notes**: Mark important moments in the timeline and jump back to them.
- **Session Snapshots**: Save and restore named groups of media with their current playback positions.
- **Portable Data**: Export JSON backups and preview merges or replacements when importing.
- **Local-First Storage**: Keep state in browser `localStorage` without requiring an account.
- **Modern React Frontend**: Built with React 19, TypeScript, Tailwind CSS v4, and Lucide React icons.

## Screenshots

![Social preview banner for ContinueTab](docs/assets/social-card.png)

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Build Tool**: Vite 8
- **AI SDK**: `@google/genai`
- **Backend / Runtime**: Express, `dotenv`, `tsx`

## Quick Start

### Prerequisites

- Node.js (LTS recommended)
- npm

### Installation

1. Clone the repository:

```bash
git clone https://github.com/RedKaiser505/ContinueTab.git
cd ContinueTab
```

2. Install dependencies:

```bash
npm install
```

3. Configure environment variables:

Copy `.env.example` to `.env` and add any required configuration values:

```bash
cp .env.example .env
```

4. Start the development server:

```bash
npm run dev
```

The app runs on port `3000` by default (`http://localhost:3000`).

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Vite dev server on `0.0.0.0:3000` |
| `npm run build` | Builds the application for production |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist` and `server.js` |

## Environment Variables

Refer to `.env.example` in the root directory for the required environment variables before running the application.

## Contributing

Contributions are welcome! Feel free to open an issue or submit a pull request against the `main` branch.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/your-feature`)
3. Commit your changes (`git commit -m 'Add your feature'`)
4. Push to the branch (`git push origin feature/your-feature`)
5. Open a Pull Request

## License

No license file is currently included in this repository. Add a `LICENSE` file (such as MIT) to specify usage and distribution rights.