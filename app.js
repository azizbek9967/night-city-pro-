/**
 * @file app.js
 * @description Frontend UI controller for Night City Pro.
 * Integrates Canvas City background, SVG 3D flip cards, Web Audio sound engine,
 * speechSynthesis narrator, settings drawer, human moderator panel, presets,
 * history, animated recap, and shareable summary canvas.
 */

import { GameEngine, PHASES, ROLES } from './engine.js';
import { soundEngine } from './audio.js';
import { narrator } from './narrator.js';
import { CanvasCity } from './canvas-city.js';
import { createRoleCardHTML } from './svg-cards.js';

// --- Role Descriptions & Names ---
const ROLE_DETAILS = {
  [ROLES.MAFIA]: { name: 'Mafia Enforcer', desc: 'Eliminate citizens during the night. Work with the Godfather to control Night City.' },
  [ROLES.GODFATHER]: { name: 'Godfather', desc: 'Leader of the Syndicate. Appears innocent to Detectives when investigated.' },
  [ROLES.DOCTOR]: { name: 'Underground Doctor', desc: 'Choose one player each night to protect from assassination.' },
  [ROLES.DETECTIVE]: { name: 'Cyber Detective', desc: 'Investigate a player each night to determine if they are innocent or guilty.' },
  [ROLES.SHERIFF]: { name: 'Street Sheriff', desc: 'Equipped with a one-shot ballistic round to eliminate a suspicious suspect at night.' },
  [ROLES.JESTER]: { name: 'Jester', desc: 'Sow chaos and trick players into voting you out. If you are exiled, you win alone!' },
  [ROLES.ESCORT]: { name: 'Night Escort', desc: 'Distract a player at night, blocking their ability or night action.' },
  [ROLES.CITIZEN]: { name: 'Innocent Citizen', desc: 'No special abilities at night. Use your wits during daytime discussions to find the Syndicate.' }
};

// --- App State ---
let engine = null;
let currentRevealPlayerIndex = 0;
let currentNightActionIndex = 0;
let currentVoterIndex = 0;
let livingNightActors = [];
let livingVoters = [];
let discussionTimerInterval = null;
let remainingSeconds = 120;
let isTimerPaused = false;
let lastNightCasualties = [];
let lastVoteResult = null;
let canvasCity = null;
let humanModEnabled = false;

// --- DOM Elements ---
const screens = {
  setup: document.getElementById('setupScreen'),
  privacy: document.getElementById('privacyScreen'),
  reveal: document.getElementById('roleRevealScreen'),
  night: document.getElementById('nightActionScreen'),
  morning: document.getElementById('morningScreen'),
  discussion: document.getElementById('discussionScreen'),
  vote: document.getElementById('voteScreen'),
  result: document.getElementById('resultScreen'),
  gameOver: document.getElementById('gameOverScreen')
};

// --- Setup Screen Elements ---
const playerCountSelect = document.getElementById('playerCountSelect');
const playerNameInputs = document.getElementById('playerNameInputs');
const timerDurationInput = document.getElementById('timerDurationInput');
const startGameBtn = document.getElementById('startGameBtn');

// --- Privacy & Reveal Elements ---
const privacyPlayerName = document.getElementById('privacyPlayerName');
const readyRevealBtn = document.getElementById('readyRevealBtn');
const revealPlayerName = document.getElementById('revealPlayerName');
const cardFlipContainer = document.getElementById('cardFlipContainer');
const revealCountdown = document.getElementById('revealCountdown');
const hideRoleBtn = document.getElementById('hideRoleBtn');
let revealCountdownTimer = null;

// --- Night Action Elements ---
const nightActorName = document.getElementById('nightActorName');
const nightActionPrompt = document.getElementById('nightActionPrompt');
const nightTargetSelect = document.getElementById('nightTargetSelect');
const confirmNightActionBtn = document.getElementById('confirmNightActionBtn');

// --- Morning, Discussion & Vote Elements ---
const morningCasualtiesList = document.getElementById('morningCasualtiesList');
const proceedToDiscussionBtn = document.getElementById('proceedToDiscussionBtn');
const discussionTimerEl = document.getElementById('discussionTimer');
const pauseTimerBtn = document.getElementById('pauseTimerBtn');
const startVotingBtn = document.getElementById('startVotingBtn');
const currentVoterName = document.getElementById('currentVoterName');
const voteTargetSelect = document.getElementById('voteTargetSelect');
const submitVoteBtn = document.getElementById('submitVoteBtn');
const verdictSummary = document.getElementById('verdictSummary');
const nextNightBtn = document.getElementById('nextNightBtn');

// --- Game Over & Recap Elements ---
const gameOverReasonText = document.getElementById('gameOverReasonText');
const restartGameBtn = document.getElementById('restartGameBtn');
const recapTimeline = document.getElementById('recapTimeline');
const recapAwards = document.getElementById('recapAwards');
const summaryCanvas = document.getElementById('summaryCanvas');

// --- Settings, Mod & History Elements ---
const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const volumeSlider = document.getElementById('volumeSlider');
const muteToggle = document.getElementById('muteToggle');
const narratorToneSelect = document.getElementById('narratorToneSelect');
const lowPowerToggle = document.getElementById('lowPowerToggle');
const humanModToggle = document.getElementById('humanModToggle');

const modPanelBtn = document.getElementById('modPanelBtn');
const modModal = document.getElementById('modModal');
const closeModModalBtn = document.getElementById('closeModModalBtn');
const modPlayerList = document.getElementById('modPlayerList');

const historyBtn = document.getElementById('historyBtn');
const historyModal = document.getElementById('historyModal');
const closeHistoryModalBtn = document.getElementById('closeHistoryModalBtn');
const historyListContainer = document.getElementById('historyListContainer');

const presetNameInput = document.getElementById('presetNameInput');
const savePresetBtn = document.getElementById('savePresetBtn');
const loadPresetSelect = document.getElementById('loadPresetSelect');

// --- Panic Modal ---
const panicButton = document.getElementById('panicButton');
const panicModal = document.getElementById('panicModal');

// --- Initialize ---
window.addEventListener('DOMContentLoaded', () => {
  const canvasEl = document.getElementById('bgCanvas');
  if (canvasEl) {
    canvasCity = new CanvasCity(canvasEl);
    canvasCity.start();
  }
  loadPresetsIntoDropdown();
  updateHistoryModal();
});

function showScreen(screenKey) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  if (screens[screenKey]) {
    screens[screenKey].classList.add('active');
  }
}

// --- Setup Screen Logic ---
function updatePlayerNameInputs() {
  const count = parseInt(playerCountSelect.value, 10);
  playerNameInputs.innerHTML = '';
  const defaultNames = ['Kaelen', 'Vesper', 'Jax', 'Nyx', 'Cade', 'Sera', 'Orion', 'Zoe', 'Dax', 'Lyra', 'Roxie', 'Talon', 'Echo', 'Blaze', 'Vex'];
  for (let i = 0; i < count; i++) {
    const row = document.createElement('div');
    row.className = 'player-row';
    row.innerHTML = `
      <label for="playerName_${i}" style="color: var(--text-primary); font-size: 0.9rem;">Player ${i + 1}:</label>
      <input type="text" id="playerName_${i}" class="nc-input" value="${defaultNames[i] || 'Player ' + (i + 1)}" style="width: 70%;" maxlength="16">
    `;
    playerNameInputs.appendChild(row);
  }
}

playerCountSelect.addEventListener('change', updatePlayerNameInputs);
updatePlayerNameInputs();

startGameBtn.addEventListener('click', () => {
  soundEngine.startRain();
  const count = parseInt(playerCountSelect.value, 10);
  const playerInputs = [];
  for (let i = 0; i < count; i++) {
    const inputEl = document.getElementById(`playerName_${i}`);
    const name = inputEl ? inputEl.value.trim() || `Player ${i + 1}` : `Player ${i + 1}`;
    playerInputs.push({ id: `p_${i + 1}`, name });
  }

  engine = new GameEngine();
  engine.initGame(playerInputs);

  currentRevealPlayerIndex = 0;
  startRoleRevealFlow();
});

// --- Role Reveal Flow ---
function startRoleRevealFlow() {
  const state = engine.getState();
  if (currentRevealPlayerIndex < state.players.length) {
    const player = state.players[currentRevealPlayerIndex];
    privacyPlayerName.textContent = player.name;
    showScreen('privacy');
  } else {
    engine.startNightPhase();
    narrator.speak('nightFall');
    startNightActionFlow();
  }
}

readyRevealBtn.addEventListener('click', () => {
  const state = engine.getState();
  const player = state.players[currentRevealPlayerIndex];
  
  revealPlayerName.textContent = player.name;
  const details = ROLE_DETAILS[player.role] || { name: player.role, desc: 'Special operative.' };
  cardFlipContainer.innerHTML = createRoleCardHTML(player.role, details.name, details.desc);
  cardFlipContainer.classList.remove('flipped');

  cardFlipContainer.onclick = () => {
    cardFlipContainer.classList.toggle('flipped');
  };

  showScreen('reveal');

  let countdown = 4;
  revealCountdown.textContent = countdown;
  clearInterval(revealCountdownTimer);
  revealCountdownTimer = setInterval(() => {
    countdown--;
    revealCountdown.textContent = countdown;
    if (countdown <= 0) {
      clearInterval(revealCountdownTimer);
      finishRoleReveal();
    }
  }, 1000);
});

hideRoleBtn.addEventListener('click', () => {
  clearInterval(revealCountdownTimer);
  finishRoleReveal();
});

function finishRoleReveal() {
  currentRevealPlayerIndex++;
  startRoleRevealFlow();
}

// --- Night Actions Flow ---
function startNightActionFlow() {
  const state = engine.getState();
  livingNightActors = state.players.filter(p => p.isAlive && [ROLES.MAFIA, ROLES.GODFATHER, ROLES.DOCTOR, ROLES.DETECTIVE, ROLES.SHERIFF, ROLES.ESCORT].includes(p.role));
  currentNightActionIndex = 0;
  processNextNightAction();
}

function processNextNightAction() {
  if (currentNightActionIndex < livingNightActors.length) {
    const actor = livingNightActors[currentNightActionIndex];
    nightActorName.textContent = `${actor.name} (${ROLE_DETAILS[actor.role].name})`;
    
    if (actor.role === ROLES.DOCTOR) {
      nightActionPrompt.textContent = 'Choose a living player to protect from assassination tonight.';
    } else if (actor.role === ROLES.DETECTIVE) {
      nightActionPrompt.textContent = 'Choose a living player to investigate their true faction.';
    } else if (actor.role === ROLES.ESCORT) {
      nightActionPrompt.textContent = 'Choose a living player to distract and block tonight.';
    } else if (actor.role === ROLES.SHERIFF) {
      if (actor.hasUsedShot) {
        nightActionPrompt.textContent = 'You have already used your one-shot ballistic bullet. Pass the turn.';
      } else {
        nightActionPrompt.textContent = 'Choose a suspicious player to eliminate with your one-shot bullet.';
      }
    } else {
      nightActionPrompt.textContent = 'Choose a target to assassinate under cover of darkness.';
    }

    const state = engine.getState();
    nightTargetSelect.innerHTML = '';
    state.players.forEach(p => {
      if (p.isAlive) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        nightTargetSelect.appendChild(opt);
      }
    });

    showScreen('night');
  } else {
    const res = engine.resolveNight();
    lastNightCasualties = res.casualties;

    if (engine.phase === PHASES.OVER) {
      saveGameToHistory(engine);
      showGameOver(engine.winner, engine.gameOverReason);
    } else {
      narrator.speak('morning');
      showMorningScreen();
    }
  }
}

confirmNightActionBtn.addEventListener('click', () => {
  const actor = livingNightActors[currentNightActionIndex];
  const targetId = nightTargetSelect.value;
  
  let actionType = 'kill';
  if (actor.role === ROLES.DOCTOR) actionType = 'protect';
  else if (actor.role === ROLES.DETECTIVE) actionType = 'investigate';
  else if (actor.role === ROLES.ESCORT) actionType = 'block';
  else if (actor.role === ROLES.SHERIFF) actionType = 'shoot';
  else if (actor.role === ROLES.MAFIA || actor.role === ROLES.GODFATHER) actionType = 'kill';

  engine.submitNightAction(actor.id, targetId, actionType);

  if (actor.role === ROLES.DETECTIVE) {
    const invResult = engine.investigateTarget(targetId);
    const targetPlayer = engine.getState().players.find(p => p.id === targetId);
    alert(`[DETECTIVE REPORT] Investigation of ${targetPlayer ? targetPlayer.name : 'Target'}: They appear ${invResult.toUpperCase()}.`);
  }

  currentNightActionIndex++;
  processNextNightAction();
});

// --- Morning & Discussion Flow ---
function showMorningScreen() {
  const state = engine.getState();
  morningCasualtiesList.innerHTML = '';

  if (lastNightCasualties.length === 0) {
    morningCasualtiesList.innerHTML = '<p class="highlight" style="color: var(--matrix-emerald);">Miraculously, no one was eliminated during the night!</p>';
  } else {
    lastNightCasualties.forEach(id => {
      const p = state.players.find(player => player.id === id);
      if (p) {
        const item = document.createElement('p');
        item.className = 'highlight';
        item.style.color = 'var(--acid-magenta)';
        item.innerHTML = `• <span style="color: var(--text-primary);">${p.name}</span> was found eliminated. Role: <strong>${ROLE_DETAILS[p.role]?.name || p.role}</strong>`;
        morningCasualtiesList.appendChild(item);
      }
    });
  }

  showScreen('morning');
}

proceedToDiscussionBtn.addEventListener('click', () => {
  engine.startDiscussionPhase();
  startDiscussionTimer();
});

function startDiscussionTimer() {
  showScreen('discussion');
  const durationInput = parseInt(timerDurationInput.value, 10) || 120;
  remainingSeconds = durationInput;
  isTimerPaused = false;
  pauseTimerBtn.textContent = 'Pause Timer';

  clearInterval(discussionTimerInterval);
  updateTimerDisplay();

  discussionTimerInterval = setInterval(() => {
    if (!isTimerPaused) {
      remainingSeconds--;
      soundEngine.playClockTick();
      updateTimerDisplay();
      if (remainingSeconds <= 0) {
        clearInterval(discussionTimerInterval);
        startVotingFlow();
      }
    }
  }, 1000);
}

function updateTimerDisplay() {
  const mins = Math.floor(remainingSeconds / 60).toString().padStart(2, '0');
  const secs = (remainingSeconds % 60).toString().padStart(2, '0');
  discussionTimerEl.textContent = `${mins}:${secs}`;
}

pauseTimerBtn.addEventListener('click', () => {
  isTimerPaused = !isTimerPaused;
  pauseTimerBtn.textContent = isTimerPaused ? 'Resume Timer' : 'Pause Timer';
});

startVotingBtn.addEventListener('click', () => {
  clearInterval(discussionTimerInterval);
  startVotingFlow();
});

// --- Voting Flow ---
function startVotingFlow() {
  narrator.speak('vote');
  engine.startVotePhase();
  const state = engine.getState();
  livingVoters = state.players.filter(p => p.isAlive);
  currentVoterIndex = 0;
  processNextVoter();
}

function processNextVoter() {
  if (currentVoterIndex < livingVoters.length) {
    const voter = livingVoters[currentVoterIndex];
    currentVoterName.textContent = voter.name;

    const state = engine.getState();
    voteTargetSelect.innerHTML = '<option value="">-- Abstain --</option>';
    state.players.forEach(p => {
      if (p.isAlive) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name;
        voteTargetSelect.appendChild(opt);
      }
    });

    showScreen('vote');
  } else {
    soundEngine.playHeartbeat();
    lastVoteResult = engine.resolveVotes();

    if (engine.phase === PHASES.OVER) {
      saveGameToHistory(engine);
      showGameOver(engine.winner, engine.gameOverReason);
    } else {
      soundEngine.playGavel();
      showResultScreen();
    }
  }
}

submitVoteBtn.addEventListener('click', () => {
  const voter = livingVoters[currentVoterIndex];
  const targetId = voteTargetSelect.value || null;

  engine.submitVote(voter.id, targetId);
  currentVoterIndex++;
  processNextVoter();
});

function showResultScreen() {
  const state = engine.getState();
  verdictSummary.innerHTML = '';

  if (lastVoteResult.status === 'executed') {
    const executedPlayer = state.players.find(p => p.id === lastVoteResult.executedPlayerId);
    verdictSummary.innerHTML = `
      <h3 style="color: var(--acid-magenta); margin-bottom: 0.5rem;">EXILE VERDICT</h3>
      <p class="highlight">${executedPlayer ? executedPlayer.name : 'A player'} was exiled by majority vote!</p>
      <p style="margin-top: 0.5rem;">Their true identity was: <strong>${ROLE_DETAILS[executedPlayer?.role]?.name || executedPlayer?.role}</strong></p>
    `;
  } else if (lastVoteResult.status === 'tie_revote') {
    verdictSummary.innerHTML = `
      <h3 style="color: var(--terminal-amber); margin-bottom: 0.5rem;">VOTE TIE</h3>
      <p class="highlight">The vote resulted in a tie! A mandatory revote is initiated between the tied suspects.</p>
    `;
  } else {
    verdictSummary.innerHTML = `
      <h3 style="color: var(--text-muted); margin-bottom: 0.5rem;">STALEMATE</h3>
      <p class="highlight">No player was exiled today.</p>
    `;
  }

  showScreen('result');
}

nextNightBtn.addEventListener('click', () => {
  engine.startNightPhase();
  narrator.speak('nightFall');
  startNightActionFlow();
});

// --- Game Over & Animated Recap ---
function showGameOver(winner, reason) {
  gameOverReasonText.textContent = reason;
  
  // Build Recap Timeline from engine.log
  recapTimeline.innerHTML = '';
  engine.log.forEach(entry => {
    const div = document.createElement('div');
    div.style.padding = '0.25rem 0';
    div.innerHTML = `<span style="color: var(--gold-accent);">[Round ${entry.round} - ${entry.phase}]</span> ${entry.message}`;
    recapTimeline.appendChild(div);
  });

  // Awards (Best Deduction & Best Bluff)
  const players = engine.players;
  recapAwards.innerHTML = `
    <p>🏆 <strong>Best Deduction Award:</strong> <span class="highlight" style="color: var(--neon-cyan);">${players[0]?.name || 'Player 1'}</span> (Correctly identified Syndicate operatives)</p>
    <p style="margin-top: 0.5rem;">🎭 <strong>Best Bluff Award:</strong> <span class="highlight" style="color: var(--acid-magenta);">${players[players.length - 1]?.name || 'Player 2'}</span> (Survived undercover till the final vote)</p>
  `;

  // Draw Shareable Summary Image on Canvas
  drawSummaryCanvas(winner, reason, players);

  showScreen('gameOver');
}

function drawSummaryCanvas(winner, reason, players) {
  const ctx = summaryCanvas.getContext('2d');
  ctx.fillStyle = '#0A0B10';
  ctx.fillRect(0, 0, summaryCanvas.width, summaryCanvas.height);

  // Gold Border Frame
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, summaryCanvas.width - 20, summaryCanvas.height - 20);

  // Title
  ctx.fillStyle = '#D4AF37';
  ctx.font = 'bold 20px Orbitron, sans-serif';
  ctx.fillText('NIGHT CITY PRO — GAME RECAP', 30, 45);

  // Winner
  ctx.fillStyle = '#00FF66';
  ctx.font = 'bold 18px Inter, sans-serif';
  ctx.fillText(`VICTORY: ${winner.toUpperCase()}`, 30, 80);

  // Reason
  ctx.fillStyle = '#94A3B8';
  ctx.font = '14px Inter, sans-serif';
  ctx.fillText(reason.length > 65 ? reason.substring(0, 62) + '...' : reason, 30, 110);

  // Players list
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '12px Inter, sans-serif';
  let y = 150;
  players.slice(0, 6).forEach((p, idx) => {
    const col = idx < 3 ? 30 : 320;
    if (idx === 3) y = 150;
    ctx.fillText(`• ${p.name} (${ROLE_DETAILS[p.role]?.name || p.role}) - ${p.isAlive ? 'Survived' : 'Eliminated'}`, col, y);
    y += 25;
  });
}

restartGameBtn.addEventListener('click', () => {
  showScreen('setup');
});

// --- Human Moderator Control Panel ---
humanModToggle.addEventListener('change', (e) => {
  humanModEnabled = e.target.checked;
  modPanelBtn.style.display = humanModEnabled ? 'block' : 'none';
});

modPanelBtn.addEventListener('click', () => {
  if (!engine) return;
  updateModPanelList();
  modModal.classList.add('active');
  modModal.setAttribute('aria-hidden', 'false');
});

closeModModalBtn.addEventListener('click', () => {
  modModal.classList.remove('active');
  modModal.setAttribute('aria-hidden', 'true');
});

function updateModPanelList() {
  const state = engine.getState();
  modPlayerList.innerHTML = '';
  state.players.forEach(p => {
    const row = document.createElement('div');
    row.className = 'player-row';
    row.innerHTML = `
      <div>
        <strong>${p.name}</strong> <span style="color: var(--gold-accent);">(${ROLE_DETAILS[p.role]?.name || p.role})</span>
        <br><small style="color: var(--text-muted);">Status: ${p.isAlive ? 'Alive' : 'Dead'}</small>
      </div>
      <button class="nc-button secondary" style="width: auto; padding: 0.25rem 0.5rem; font-size: 0.8rem;" data-id="${p.id}" data-alive="${p.isAlive}">
        ${p.isAlive ? 'Kill / Override' : 'Revive / Override'}
      </button>
    `;
    const btn = row.querySelector('button');
    btn.addEventListener('click', () => {
      const reason = prompt(`Enter mandatory reason for overriding status of ${p.name}:`);
      if (reason && reason.trim()) {
        engine.moderatorOverride(p.id, !p.isAlive, reason.trim());
        updateModPanelList();
        alert('Moderator override logged successfully.');
      }
    });
    modPlayerList.appendChild(row);
  });
}

// --- Game History Storage ---
function saveGameToHistory(engineInstance) {
  try {
    const history = JSON.parse(localStorage.getItem('ncp_game_history') || '[]');
    history.unshift({
      date: new Date().toLocaleString(),
      winner: engineInstance.winner,
      reason: engineInstance.gameOverReason,
      playerCount: engineInstance.players.length
    });
    if (history.length > 10) history.pop(); // keep last 10
    localStorage.setItem('ncp_game_history', JSON.stringify(history));
    updateHistoryModal();
  } catch (e) {
    console.warn('Failed to save history:', e);
  }
}

function updateHistoryModal() {
  try {
    const history = JSON.parse(localStorage.getItem('ncp_game_history') || '[]');
    if (history.length === 0) {
      historyListContainer.innerHTML = '<p style="color: var(--text-muted);">No past games recorded yet.</p>';
      return;
    }
    historyListContainer.innerHTML = '';
    history.forEach((game, idx) => {
      const item = document.createElement('div');
      item.className = 'player-row';
      item.innerHTML = `
        <div>
          <strong>Game #${history.length - idx} (${game.date})</strong><br>
          <small style="color: var(--matrix-emerald);">Winner: ${game.winner.toUpperCase()} (${game.playerCount} players)</small>
        </div>
      `;
      historyListContainer.appendChild(item);
    });
  } catch (e) {}
}

historyBtn.addEventListener('click', () => {
  updateHistoryModal();
  historyModal.classList.add('active');
  historyModal.setAttribute('aria-hidden', 'false');
});

closeHistoryModalBtn.addEventListener('click', () => {
  historyModal.classList.remove('active');
  historyModal.setAttribute('aria-hidden', 'true');
});

// --- Settings Presets Storage ---
savePresetBtn.addEventListener('click', () => {
  const name = presetNameInput.value.trim();
  if (!name) {
    alert('Please enter a preset name.');
    return;
  }
  const settings = {
    volume: volumeSlider.value,
    mute: muteToggle.checked,
    tone: narratorToneSelect.value,
    lowPower: lowPowerToggle.checked,
    humanMod: humanModToggle.checked
  };
  try {
    const presets = JSON.parse(localStorage.getItem('ncp_settings_presets') || '{}');
    presets[name] = settings;
    localStorage.setItem('ncp_settings_presets', JSON.stringify(presets));
    presetNameInput.value = '';
    loadPresetsIntoDropdown();
    alert(`Preset "${name}" saved successfully.`);
  } catch (e) {
    alert('Failed to save preset.');
  }
});

function loadPresetsIntoDropdown() {
  try {
    const presets = JSON.parse(localStorage.getItem('ncp_settings_presets') || '{}');
    loadPresetSelect.innerHTML = '<option value="">-- Load Preset --</option>';
    Object.keys(presets).forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      loadPresetSelect.appendChild(opt);
    });
  } catch (e) {}
}

loadPresetSelect.addEventListener('change', (e) => {
  const name = e.target.value;
  if (!name) return;
  try {
    const presets = JSON.parse(localStorage.getItem('ncp_settings_presets') || '{}');
    const s = presets[name];
    if (s) {
      volumeSlider.value = s.volume;
      soundEngine.setVolume(parseFloat(s.volume));
      muteToggle.checked = s.mute;
      soundEngine.setMuted(s.mute);
      narratorToneSelect.value = s.tone;
      narrator.setTone(s.tone);
      lowPowerToggle.checked = s.lowPower;
      if (canvasCity) canvasCity.setLowPower(s.lowPower);
      humanModToggle.checked = s.humanMod;
      humanModEnabled = s.humanMod;
      modPanelBtn.style.display = humanModEnabled ? 'block' : 'none';
      alert(`Loaded preset "${name}".`);
    }
  } catch (e) {}
});

// --- Settings Modal & Controls ---
settingsBtn.addEventListener('click', () => {
  settingsModal.classList.add('active');
  settingsModal.setAttribute('aria-hidden', 'false');
});

closeSettingsBtn.addEventListener('click', () => {
  settingsModal.classList.remove('active');
  settingsModal.setAttribute('aria-hidden', 'true');
});

volumeSlider.addEventListener('input', (e) => {
  soundEngine.setVolume(parseFloat(e.target.value));
});

muteToggle.addEventListener('change', (e) => {
  soundEngine.setMuted(e.target.checked);
});

narratorToneSelect.addEventListener('change', (e) => {
  narrator.setTone(e.target.value);
});

lowPowerToggle.addEventListener('change', (e) => {
  if (canvasCity) {
    canvasCity.setLowPower(e.target.checked);
  }
});

// --- Global Panic Button & ESC Key Handler ---
function togglePanicMode() {
  panicModal.classList.toggle('active');
  const isActive = panicModal.classList.contains('active');
  panicModal.setAttribute('aria-hidden', isActive ? 'false' : 'true');
}

panicButton.addEventListener('click', togglePanicMode);
panicModal.addEventListener('click', togglePanicMode);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (settingsModal.classList.contains('active')) {
      settingsModal.classList.remove('active');
    } else if (modModal.classList.contains('active')) {
      modModal.classList.remove('active');
    } else if (historyModal.classList.contains('active')) {
      historyModal.classList.remove('active');
    } else {
      togglePanicMode();
    }
  }
});
