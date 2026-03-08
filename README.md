# Guess Me - Terminal Word Scramble

Guess Me is a hacker-style word scramble game that runs inside a MacOS terminal-inspired web UI.

## Features

- Mac terminal look with red/yellow/green controls
- Neon green terminal text with glow
- Typing animations, blinking/glowing cursor
- Score counter and attempts indicator
- Boot and loading animations
- Correct and wrong answer sound effects
- Java backend API + HTML/CSS/JS frontend

## Project Structure

- `index.html` - main terminal UI
- `styles.css` - terminal styling and animations
- `script.js` - game UI logic, typing, audio, API calls
- `WordScrambleGame.java` - console game + API server (`GuessMeServer`)

## Run Locally

1. Compile Java:

```bash
javac WordScrambleGame.java
```

2. Start backend server:

```bash
java GuessMeServer
```

3. Open frontend:

- Open `index.html` in your browser

When running locally, frontend uses:

- `http://localhost:8080/api`

## API Base URL Mode

`script.js` uses automatic API selection:

- Local / `file://` / localhost: `http://localhost:8080/api`
- Hosted domain: `PROD_API_BASE`

Update this line before production deployment:

```js
const PROD_API_BASE = "https://your-render-service.onrender.com/api";
```

## Deploy Backend (Render)

1. Create a new Render Web Service from this repository.
2. Use:
- Build command: `javac WordScrambleGame.java`
- Start command: `java GuessMeServer`
3. In `WordScrambleGame.java`, set the server port to use `PORT` env variable:

```java
private static final int PORT = Integer.parseInt(
    System.getenv().getOrDefault("PORT", "8080")
);
```

4. Copy your Render URL and set it in `PROD_API_BASE` in `script.js`.

## Deploy Frontend (Netlify/Vercel)

1. Import the same GitHub repository.
2. Publish from root directory (where `index.html` exists).
3. No build command required.

## GitHub Push Commands

```bash
git init
git branch -M main
git add .
git commit -m "Initial Guess Me terminal app"
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

If remote already exists:

```bash
git remote set-url origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```
