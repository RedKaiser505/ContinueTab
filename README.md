![Social preview banner for ContinueTab](docs/assets/social-card.png)

# ContinueTab

[![GitHub stars](https://img.shields.io/github/stars/RedKaiser505/ContinueTab?style=social)](https://github.com/RedKaiser505/ContinueTab/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/RedKaiser505/ContinueTab)](https://github.com/RedKaiser505/ContinueTab/commits/main)
[![Top language](https://img.shields.io/github/languages/top/RedKaiser505/ContinueTab)](https://github.com/RedKaiser505/ContinueTab)

ContinueTab is a TypeScript and React developer tool designed to help you keep track of your work so you never lose your progress. Built with Vite, Tailwind CSS, Express, and the Google GenAI SDK (`@google/genai`).

## Table of Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Available Scripts](#available-scripts)
- [Environment Variables](#environment-variables)
- [Contributing](#contributing)
- [License](#license)

## Features

- **Progress Continuity**: Focused workflow designed to prevent lost progress across sessions.
- **AI Integration**: Configured with `@google/genai` for intelligent assistance and context handling.
- **Modern React Frontend**: Built on React 19, TypeScript, Tailwind CSS v4, and Lucide React icons.
- **Fast Tooling**: Powered by Vite for instant local development and optimized production builds.
- **Express Support**: Includes Express and `dotenv` for server-side routing and environment configuration.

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