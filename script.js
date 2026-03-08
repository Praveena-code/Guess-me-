const terminalBody = document.getElementById("terminalBody");
const scoreValue = document.getElementById("scoreValue");
const attemptsValue = document.getElementById("attemptsValue");
const roundsValue = document.getElementById("roundsValue");

const TYPE_SPEED = 30;
const LINE_PAUSE = 320;
const MESSAGE_GAP = 110;
const PROD_API_BASE = "https://your-render-service.onrender.com/api";
const isLocalRuntime =
  window.location.protocol === "file:" ||
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";
const API_BASE = isLocalRuntime ? "http://localhost:8080/api" : PROD_API_BASE;

let currentRoundId = "";
let attemptsLeft = 3;
let score = 0;
let roundsPlayed = 0;
let isInputLocked = true;
let awaitingReplayCommand = false;
let commandInput;
let inputMirror;
let activePromptForm;
let audioContext;
let audioUnlockInstalled = false;

const introBase = [
  "=== Guess Me ===",
  "Booting terminal game shell...",
  "Scramble engine online.",
  ""
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createOutputLine() {
  const line = document.createElement("p");
  line.className = "line line--animated";
  terminalBody.appendChild(line);
  return line;
}

function scrollToLatest() {
  terminalBody.scrollTop = terminalBody.scrollHeight;
}

function setRoundTransition(isActive) {
  terminalBody.classList.toggle("terminal__body--transition", isActive);
}

function updateStatusIndicators() {
  scoreValue.textContent = String(score);
  attemptsValue.textContent = String(Math.max(0, attemptsLeft));
  roundsValue.textContent = String(roundsPlayed);
}

function getTypeDelay(char) {
  if (char === " ") {
    return TYPE_SPEED * 0.55;
  }
  if (char === "." || char === "," || char === ":") {
    return TYPE_SPEED * 1.35;
  }
  return TYPE_SPEED + Math.random() * 16;
}

async function ensureAudioContextReady() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) {
    return null;
  }

  if (!audioContext) {
    audioContext = new Context();
  }

  if (audioContext.state === "suspended") {
    try {
      await audioContext.resume();
    } catch (error) {
      return null;
    }
  }

  return audioContext;
}

function installAudioUnlock() {
  if (audioUnlockInstalled) {
    return;
  }

  audioUnlockInstalled = true;
  const unlock = async () => {
    await ensureAudioContextReady();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    window.removeEventListener("touchstart", unlock);
  };

  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
  window.addEventListener("touchstart", unlock, { once: true });
}

function playWrongFallback(context) {
  const now = context.currentTime;
  const gain = context.createGain();
  gain.connect(context.destination);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.32, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.08, now + 0.2);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

  const oscA = context.createOscillator();
  oscA.type = "square";
  oscA.frequency.setValueAtTime(230, now);
  oscA.frequency.exponentialRampToValueAtTime(120, now + 0.42);
  oscA.connect(gain);

  const oscB = context.createOscillator();
  oscB.type = "sawtooth";
  oscB.frequency.setValueAtTime(180, now + 0.01);
  oscB.frequency.exponentialRampToValueAtTime(90, now + 0.4);
  oscB.connect(gain);

  oscA.start(now);
  oscB.start(now + 0.01);
  oscA.stop(now + 0.45);
  oscB.stop(now + 0.41);
}

async function playSuccessSound() {
  const context = await ensureAudioContextReady();
  if (!context) {
    return;
  }

  const now = context.currentTime;
  const gain = context.createGain();
  gain.connect(context.destination);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.22, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

  const toneA = context.createOscillator();
  toneA.type = "triangle";
  toneA.frequency.setValueAtTime(740, now);
  toneA.frequency.exponentialRampToValueAtTime(1040, now + 0.19);
  toneA.connect(gain);

  const toneB = context.createOscillator();
  toneB.type = "sine";
  toneB.frequency.setValueAtTime(980, now + 0.04);
  toneB.connect(gain);

  toneA.start(now);
  toneB.start(now + 0.05);
  toneA.stop(now + 0.24);
  toneB.stop(now + 0.24);
}

async function playWrongSound() {
  const context = await ensureAudioContextReady();
  if (!context) {
    return;
  }

  try {
    const now = context.currentTime;
    const gain = context.createGain();
    gain.connect(context.destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.28, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.1, now + 0.34);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

    const airyFilter = context.createBiquadFilter();
    airyFilter.type = "bandpass";
    airyFilter.frequency.setValueAtTime(980, now);
    airyFilter.Q.setValueAtTime(0.9, now);
    airyFilter.connect(gain);

    const whoosh = context.createOscillator();
    whoosh.type = "sawtooth";
    whoosh.frequency.setValueAtTime(360, now);
    whoosh.frequency.exponentialRampToValueAtTime(120, now + 0.52);

    const airTone = context.createOscillator();
    airTone.type = "triangle";
    airTone.frequency.setValueAtTime(680, now);
    airTone.frequency.exponentialRampToValueAtTime(260, now + 0.48);

    whoosh.connect(airyFilter);
    airTone.connect(airyFilter);

    whoosh.start(now);
    airTone.start(now + 0.015);
    whoosh.stop(now + 0.58);
    airTone.stop(now + 0.54);
  } catch (error) {
    playWrongFallback(context);
    return;
  }

  // Always layer a clear low buzz so wrong answers are audible on all devices.
  playWrongFallback(context);
}

async function showBootAnimation() {
  await typeLine("[boot] Guess Me terminal kernel v1.0");
  await typeLine("[boot] verifying modules...");

  const progressLine = createOutputLine();
  const textNode = document.createTextNode("");
  const cursor = document.createElement("span");
  cursor.className = "cursor";
  progressLine.appendChild(textNode);
  progressLine.appendChild(cursor);

  const steps = 18;
  for (let i = 0; i <= steps; i += 1) {
    const done = "#".repeat(i);
    const todo = "-".repeat(steps - i);
    const percent = Math.round((i / steps) * 100);
    textNode.textContent = `[boot] [${done}${todo}] ${percent}%`;
    scrollToLatest();
    await wait(42 + Math.random() * 40);
  }

  cursor.remove();
  await typeLine("[boot] system online");
}

async function showLoadingAnimation(message, durationMs) {
  const line = createOutputLine();
  const textNode = document.createTextNode("");
  const cursor = document.createElement("span");
  cursor.className = "cursor";
  line.appendChild(textNode);
  line.appendChild(cursor);

  const frames = ["|", "/", "-", "\\"];
  const endAt = Date.now() + durationMs;
  let frame = 0;

  while (Date.now() < endAt) {
    textNode.textContent = `> ${message} ${frames[frame % frames.length]}`;
    frame += 1;
    scrollToLatest();
    await wait(90);
  }

  textNode.textContent = `> ${message} done`;
  cursor.remove();
  await wait(MESSAGE_GAP);
}

async function typeLine(text) {
  const line = createOutputLine();
  const textNode = document.createTextNode("");
  const cursor = document.createElement("span");
  cursor.className = "cursor";

  line.appendChild(textNode);
  line.appendChild(cursor);

  for (const char of text) {
    textNode.textContent += char;
    scrollToLatest();
    await wait(getTypeDelay(char));
  }

  cursor.remove();
  await wait(MESSAGE_GAP);
}

function updateMirror() {
  inputMirror.textContent = commandInput.value;
  scrollToLatest();
}

function createCommandPrompt() {
  const promptLine = document.createElement("form");
  promptLine.className = "line command-line";
  promptLine.autocomplete = "off";

  promptLine.innerHTML =
    '<span class="prompt">guest@guess-me:~$</span>' +
    '<label class="command-input-wrap" aria-label="Enter your guess">' +
    '  <span id="inputMirror" class="command-input-mirror"></span>' +
    '  <span class="cursor"></span>' +
    '  <input id="commandInput" class="command-input" type="text" spellcheck="false" autocomplete="off" />' +
    '</label>';

  terminalBody.appendChild(promptLine);
  activePromptForm = promptLine;
  commandInput = promptLine.querySelector("#commandInput");
  inputMirror = promptLine.querySelector("#inputMirror");

  commandInput.addEventListener("input", updateMirror);
  commandInput.addEventListener("blur", () => {
    if (!isInputLocked) {
      commandInput.focus();
    }
  });

  promptLine.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isInputLocked) {
      return;
    }

    const guess = commandInput.value.trim();
    if (!guess) {
      return;
    }

    isInputLocked = true;
    commandInput.disabled = true;
    await ensureAudioContextReady();
    finalizePromptToHistory(guess);
    await handleCommand(guess);
  });
}

function finalizePromptToHistory(text) {
  if (!activePromptForm) {
    return;
  }

  const historyLine = document.createElement("p");
  historyLine.className = "line line--animated";
  historyLine.innerHTML = `<span class="prompt">guest@guess-me:~$</span> ${text}`;
  activePromptForm.replaceWith(historyLine);
  activePromptForm = null;
}

function placeFreshPrompt() {
  createCommandPrompt();
  isInputLocked = false;
  commandInput.disabled = false;
  commandInput.value = "";
  inputMirror.textContent = "";
  commandInput.focus();
  scrollToLatest();
}

async function handleCommand(command) {
  if (awaitingReplayCommand) {
    await handleReplayCommand(command);
    return;
  }

  await handleGuess(command);
}

async function handleReplayCommand(command) {
  const normalized = command.trim().toLowerCase();
  if (normalized === "play again" || normalized === "yes" || normalized === "restart") {
    awaitingReplayCommand = false;
    await typeLine("> Launching fresh round...");
    await startRound(true);
    return;
  }

  if (normalized === "exit" || normalized === "no" || normalized === "quit") {
    awaitingReplayCommand = false;
    attemptsLeft = 0;
    updateStatusIndicators();
    await typeLine("> Session closed. Thanks for playing Guess Me.");
    await typeLine(`> Final score: ${score}`);
    return;
  }

  await typeLine('> Unknown command. Type "play again" or "exit".');
  await wait(150);
  placeFreshPrompt();
}

async function handleGuess(guess) {

  let response;
  try {
    response = await fetch(`${API_BASE}/guess`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        roundId: currentRoundId,
        guess
      })
    });
  } catch (error) {
    await typeLine("> Server offline. Start GuessMeServer first.");
    await wait(180);
    placeFreshPrompt();
    return;
  }

  if (!response.ok) {
    await typeLine("> Unable to process guess. Try again.");
    await wait(180);
    placeFreshPrompt();
    return;
  }

  const result = await response.json();

  if (result.status === "correct") {
    roundsPlayed += 1;
    score += 10;
    updateStatusIndicators();
    await playSuccessSound();
    await typeLine("> Correct!");
    await typeLine("Access granted. Puzzle solved.");
    await typeLine(`> Score: ${score}`);
    await promptReplayCommand();
    return;
  }

  attemptsLeft = Number(result.attemptsLeft ?? attemptsLeft);
  updateStatusIndicators();
  await playWrongSound();
  await typeLine(result.message || "> Wrong guess. Try again.");
  await typeLine(`> Attempts left: ${attemptsLeft}`);

  if (attemptsLeft <= 0) {
    roundsPlayed += 1;
    updateStatusIndicators();
    await typeLine("> Session ended.");
    await typeLine(`> Answer: ${result.answer || "unknown"}`);
    await typeLine(`> Score: ${score}`);
    await promptReplayCommand();
    return;
  }

  await wait(180);
  placeFreshPrompt();
}

async function promptReplayCommand() {
  awaitingReplayCommand = true;
  await wait(200);
  await typeLine('> Type "play again" to continue or "exit" to quit.');
  placeFreshPrompt();
}

async function getRound() {
  const response = await fetch(`${API_BASE}/round`);
  if (!response.ok) {
    throw new Error("Failed to load round");
  }
  return response.json();
}

async function startRound(afterWin) {
  try {
    setRoundTransition(true);
    await showLoadingAnimation("Generating scrambled word", 780);
    const round = await getRound();
    currentRoundId = round.roundId;
    attemptsLeft = Number(round.attemptsLeft || 3);
    awaitingReplayCommand = false;
    updateStatusIndicators();

    if (afterWin) {
      await typeLine("Starting next round...");
    } else {
      await typeLine("Round initialized.");
    }

    await typeLine(`Scrambled word: ${round.scrambled}`);
    await typeLine(`Attempts left: ${attemptsLeft}`);
    await typeLine(`Score: ${score}`);
    await typeLine(`Rounds played: ${roundsPlayed}`);
    await typeLine("Enter your guess:");
    placeFreshPrompt();
  } catch (error) {
    await typeLine("> Could not reach API at http://localhost:8080");
    await typeLine("> Run: javac WordScrambleGame.java && java GuessMeServer");
  } finally {
    setRoundTransition(false);
  }
}

async function boot() {
  installAudioUnlock();
  updateStatusIndicators();
  await showBootAnimation();
  await showLoadingAnimation("Loading game...", 900);

  for (const item of introBase) {
    if (item.length === 0) {
      terminalBody.appendChild(document.createElement("br"));
      continue;
    }

    await typeLine(item);
    await wait(LINE_PAUSE);
  }

  await startRound(false);
}

boot();
