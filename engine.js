/**
 * @file engine.js
 * @description Pure state machine game engine for Night City Pro.
 * Contains zero DOM manipulation code, pure state transitions, seeded RNG,
 * event logging, 8 roles, night action resolution order, voting rules,
 * win conditions, balanced role composition generation, and moderator overrides.
 */

// --- 1. Seeded PRNG (Mulberry32) ---
export function createRNG(seed = Date.now()) {
  let s = seed >>> 0;
  return function next() {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- 2. Constants & Role Definitions ---
export const PHASES = {
  SETUP: 'setup',
  DEAL: 'deal',
  NIGHT: 'night',
  MORNING: 'morning',
  DISCUSSION: 'discussion',
  VOTE: 'vote',
  RESULT: 'result',
  OVER: 'over'
};

export const ROLES = {
  MAFIA: 'mafia',
  GODFATHER: 'godfather',
  DOCTOR: 'doctor',
  DETECTIVE: 'detective',
  SHERIFF: 'sheriff',
  JESTER: 'jester',
  ESCORT: 'escort',
  CITIZEN: 'citizen'
};

export const FACTIONS = {
  TOWN: 'town',
  MAFIA: 'mafia',
  NEUTRAL: 'neutral'
};

export const ROLE_FACTION = {
  [ROLES.MAFIA]: FACTIONS.MAFIA,
  [ROLES.GODFATHER]: FACTIONS.MAFIA,
  [ROLES.DOCTOR]: FACTIONS.TOWN,
  [ROLES.DETECTIVE]: FACTIONS.TOWN,
  [ROLES.SHERIFF]: FACTIONS.TOWN,
  [ROLES.JESTER]: FACTIONS.NEUTRAL,
  [ROLES.ESCORT]: FACTIONS.TOWN,
  [ROLES.CITIZEN]: FACTIONS.TOWN
};

// --- 3. Role Composition Balancer (FIX #1: Strict bounds clamping 4-15) ---
export function getSuggestedRoleComposition(count) {
  const num = Math.max(4, Math.min(15, count));
  const roles = [ROLES.GODFATHER, ROLES.DOCTOR, ROLES.DETECTIVE, ROLES.MAFIA];
  
  if (num >= 6) roles.push(ROLES.JESTER);
  if (num >= 7) roles.push(ROLES.ESCORT);
  if (num >= 8) roles.push(ROLES.SHERIFF);
  if (num >= 9) roles.push(ROLES.MAFIA);
  if (num >= 10) roles.push(ROLES.CITIZEN);
  if (num >= 11) roles.push(ROLES.DOCTOR);
  if (num >= 12) roles.push(ROLES.MAFIA);
  if (num >= 13) roles.push(ROLES.CITIZEN);
  if (num >= 14) roles.push(ROLES.ESCORT);
  if (num >= 15) roles.push(ROLES.CITIZEN);

  while (roles.length < num) {
    roles.push(ROLES.CITIZEN);
  }
  return roles;
}

// --- 4. Game Engine Class ---
export class GameEngine {
  constructor(config = {}) {
    this.seed = config.seed || Date.now();
    this.rng = createRNG(this.seed);
    this.phase = PHASES.SETUP;
    this.round = 0;
    this.players = [];
    this.nightActions = {};
    this.votes = {};
    this.revoteCount = 0;
    this.log = [];
    this.winner = null;
    this.gameOverReason = '';
  }

  logEvent(message, meta = {}) {
    const entry = {
      round: this.round,
      phase: this.phase,
      timestamp: Date.now(),
      message,
      meta
    };
    this.log.push(entry);
    return entry;
  }

  initGame(playerInputs, customRoles = null) {
    if (playerInputs.length < 4 || playerInputs.length > 15) {
      throw new Error('Player count must be between 4 and 15.');
    }

    const roleList = customRoles || getSuggestedRoleComposition(playerInputs.length);
    
    const shuffledRoles = [...roleList];
    for (let i = shuffledRoles.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [shuffledRoles[i], shuffledRoles[j]] = [shuffledRoles[j], shuffledRoles[i]];
    }

    this.players = playerInputs.map((p, index) => ({
      id: p.id || `p_${index + 1}`,
      name: p.name,
      role: shuffledRoles[index],
      faction: ROLE_FACTION[shuffledRoles[index]],
      isAlive: true,
      hasUsedShot: false,
      statusEffects: []
    }));

    this.phase = PHASES.DEAL;
    this.round = 0;
    this.nightActions = {};
    this.votes = {};
    this.revoteCount = 0;
    this.winner = null;
    this.gameOverReason = '';

    this.logEvent('Game initialized with role composition.', { playerCount: this.players.length });
    return this.getState();
  }

  startNightPhase() {
    if (this.phase !== PHASES.DEAL && this.phase !== PHASES.RESULT) {
      throw new Error(`Cannot start night from phase: ${this.phase}`);
    }
    this.round++;
    this.phase = PHASES.NIGHT;
    this.nightActions = {};
    this.players.forEach(p => {
      p.statusEffects = [];
    });
    this.logEvent(`Night ${this.round} has fallen.`);
    return this.getState();
  }

  submitNightAction(actorId, targetId, actionType) {
    if (this.phase !== PHASES.NIGHT) {
      throw new Error('Night actions can only be submitted during the NIGHT phase.');
    }
    const actor = this.players.find(p => p.id === actorId);
    if (!actor || !actor.isAlive) {
      throw new Error('Actor must be alive to perform a night action.');
    }

    this.nightActions[actorId] = { actorId, targetId, actionType };
    this.logEvent(`Player ${actor.name} registered night action.`);
    return this.getState();
  }

  /**
   * --- NIGHT RESOLUTION ORDER (FIX #3: Strict Execution Precedence) ---
   * 1. Escort (Block) evaluated first
   * 2. Doctor (Protect) evaluated second
   * 3. Mafia / Godfather (Kill) evaluated third (respecting blocks & protects)
   * 4. Sheriff (Shoot) evaluated fourth
   */
  resolveNight() {
    if (this.phase !== PHASES.NIGHT) {
      throw new Error('Night can only be resolved during the NIGHT phase.');
    }

    const killedPlayerIds = new Set();
    const actionResults = {};

    // Step 1: ESCORT (Block)
    Object.values(this.nightActions).forEach(action => {
      if (action.actionType === 'block') {
        const target = this.players.find(p => p.id === action.targetId);
        if (target && target.isAlive) {
          target.statusEffects.push('blocked');
          actionResults[action.actorId] = { result: 'blocked', targetId: target.id };
          this.logEvent(`Escort blocked player ${target.name}.`);
        }
      }
    });

    // Step 2: DOCTOR (Protect)
    const protectedPlayerIds = new Set();
    Object.values(this.nightActions).forEach(action => {
      if (action.actionType === 'protect') {
        const actor = this.players.find(p => p.id === action.actorId);
        if (actor && actor.isAlive && !actor.statusEffects.includes('blocked')) {
          const target = this.players.find(p => p.id === action.targetId);
          if (target && target.isAlive) {
            protectedPlayerIds.add(target.id);
            target.statusEffects.push('protected');
            this.logEvent(`Doctor protected player ${target.name}.`);
          }
        }
      }
    });

    // Step 3: MAFIA / GODFATHER (Kill)
    Object.values(this.nightActions).forEach(action => {
      if (action.actionType === 'kill') {
        const actor = this.players.find(p => p.id === action.actorId);
        if (actor && actor.isAlive && !actor.statusEffects.includes('blocked')) {
          const target = this.players.find(p => p.id === action.targetId);
          if (target && target.isAlive) {
            if (protectedPlayerIds.has(target.id)) {
              this.logEvent(`Target ${target.name} was attacked by Mafia but saved by the Doctor!`);
            } else {
              killedPlayerIds.add(target.id);
              this.logEvent(`Player ${target.name} was assassinated during the night.`);
            }
          }
        } else if (actor && actor.statusEffects.includes('blocked')) {
          this.logEvent(`Mafia action was blocked by an Escort.`);
        }
      }
    });

    // Step 4: SHERIFF (Shoot)
    Object.values(this.nightActions).forEach(action => {
      if (action.actionType === 'shoot') {
        const actor = this.players.find(p => p.id === action.actorId);
        if (actor && actor.role === ROLES.SHERIFF && actor.isAlive && !actor.statusEffects.includes('blocked') && !actor.hasUsedShot) {
          actor.hasUsedShot = true;
          const target = this.players.find(p => p.id === action.targetId);
          if (target && target.isAlive) {
            if (protectedPlayerIds.has(target.id)) {
              this.logEvent(`Sheriff shot at ${target.name}, but they were protected by the Doctor.`);
            } else {
              killedPlayerIds.add(target.id);
              this.logEvent(`Sheriff shot and eliminated ${target.name} during the night!`);
            }
          }
        }
      }
    });

    killedPlayerIds.forEach(id => {
      const p = this.players.find(player => player.id === id);
      if (p) p.isAlive = false;
    });

    this.phase = PHASES.MORNING;

    const winCheck = this.checkWinConditions();
    if (winCheck.isOver) {
      this.phase = PHASES.OVER;
      this.winner = winCheck.winner;
      this.gameOverReason = winCheck.reason;
      this.logEvent(`Game Over: ${winCheck.reason}`, { winner: winCheck.winner });
    }

    return {
      state: this.getState(),
      casualties: Array.from(killedPlayerIds),
      actionResults
    };
  }

  startDiscussionPhase() {
    if (this.phase !== PHASES.MORNING) {
      throw new Error('Discussion can only start from MORNING phase.');
    }
    this.phase = PHASES.DISCUSSION;
    this.logEvent('Day discussion started.');
    return this.getState();
  }

  startVotePhase() {
    if (this.phase !== PHASES.DISCUSSION && this.phase !== PHASES.VOTE) {
      throw new Error('Vote phase must follow discussion or revote.');
    }
    this.phase = PHASES.VOTE;
    this.votes = {};
    this.logEvent('Voting phase opened.');
    return this.getState();
  }

  submitVote(voterId, targetId) {
    if (this.phase !== PHASES.VOTE) {
      throw new Error('Votes can only be submitted during the VOTE phase.');
    }
    const voter = this.players.find(p => p.id === voterId);
    if (!voter || !voter.isAlive) {
      throw new Error('Voter must be alive.');
    }
    if (targetId !== null) {
      const target = this.players.find(p => p.id === targetId);
      if (!target || !target.isAlive) {
        throw new Error('Vote target must be a living player.');
      }
    }

    this.votes[voterId] = targetId;
    this.logEvent(`Player ${voter.name} cast vote.`);
    return this.getState();
  }

  resolveVotes() {
    if (this.phase !== PHASES.VOTE) {
      throw new Error('Votes can only be resolved during the VOTE phase.');
    }

    const voteCounts = {};
    Object.values(this.votes).forEach(targetId => {
      if (targetId !== null) {
        voteCounts[targetId] = (voteCounts[targetId] || 0) + 1;
      }
    });

    let maxVotes = 0;
    let topTargets = [];
    Object.entries(voteCounts).forEach(([targetId, count]) => {
      if (count > maxVotes) {
        maxVotes = count;
        topTargets = [targetId];
      } else if (count === maxVotes) {
        topTargets.push(targetId);
      }
    });

    if (topTargets.length > 1) {
      if (this.revoteCount === 0) {
        this.revoteCount++;
        this.logEvent('Vote resulted in a tie. Initiating revote rule.');
        return { status: 'tie_revote', tiedPlayerIds: topTargets };
      } else {
        this.phase = PHASES.RESULT;
        this.revoteCount = 0;
        this.logEvent('Tie persisted after revote. No player executed today.');
        return { status: 'no_execution', executedPlayerId: null };
      }
    }

    this.revoteCount = 0;
    if (topTargets.length === 1) {
      const executedId = topTargets[0];
      const executedPlayer = this.players.find(p => p.id === executedId);
      if (executedPlayer) {
        executedPlayer.isAlive = false;
        this.phase = PHASES.RESULT;
        this.logEvent(`Player ${executedPlayer.name} was executed by majority vote. Role: ${executedPlayer.role}`);

        // FIX #4: Immediate Jester win priority before win check
        if (executedPlayer.role === ROLES.JESTER) {
          this.phase = PHASES.OVER;
          this.winner = FACTIONS.NEUTRAL;
          this.gameOverReason = `The Jester (${executedPlayer.name}) was successfully voted out and wins the game!`;
          this.logEvent(this.gameOverReason);
          return { status: 'jester_win', executedPlayerId: executedId };
        }

        const winCheck = this.checkWinConditions();
        if (winCheck.isOver) {
          this.phase = PHASES.OVER;
          this.winner = winCheck.winner;
          this.gameOverReason = winCheck.reason;
          this.logEvent(`Game Over: ${winCheck.reason}`);
        }

        return { status: 'executed', executedPlayerId: executedId };
      }
    }

    this.phase = PHASES.RESULT;
    this.logEvent('No votes cast. Day ended without execution.');
    return { status: 'no_votes', executedPlayerId: null };
  }

  checkWinConditions() {
    const livingPlayers = this.players.filter(p => p.isAlive);
    const livingMafia = livingPlayers.filter(p => p.faction === FACTIONS.MAFIA);
    const livingTown = livingPlayers.filter(p => p.faction === FACTIONS.TOWN);
    const livingNeutral = livingPlayers.filter(p => p.faction === FACTIONS.NEUTRAL);

    if (livingMafia.length === 0) {
      return { isOver: true, winner: FACTIONS.TOWN, reason: 'All Mafia members have been eliminated. Town wins!' };
    }

    if (livingMafia.length >= livingTown.length + livingNeutral.length) {
      return { isOver: true, winner: FACTIONS.MAFIA, reason: 'Mafia has equal or greater numbers than Town. Mafia controls Night City!' };
    }

    return { isOver: false, winner: null, reason: '' };
  }

  investigateTarget(targetId) {
    const target = this.players.find(p => p.id === targetId);
    if (!target) return 'unknown';
    if (target.role === ROLES.MAFIA) return 'guilty';
    return 'innocent';
  }

  moderatorOverride(playerId, newIsAliveStatus, reason) {
    const player = this.players.find(p => p.id === playerId);
    if (!player) throw new Error('Player not found');
    const oldStatus = player.isAlive;
    player.isAlive = newIsAliveStatus;
    this.logEvent(`[MODERATOR OVERRIDE] Player ${player.name} status changed from ${oldStatus ? 'Alive' : 'Dead'} to ${newIsAliveStatus ? 'Alive' : 'Dead'}. Reason: "${reason}"`);
    return this.getState();
  }

  getState() {
    return {
      seed: this.seed,
      phase: this.phase,
      round: this.round,
      winner: this.winner,
      gameOverReason: this.gameOverReason,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        role: p.role,
        faction: p.faction,
        isAlive: p.isAlive,
        hasUsedShot: p.hasUsedShot,
        statusEffects: [...p.statusEffects]
      })),
      nightActions: { ...this.nightActions },
      votes: { ...this.votes },
      logCount: this.log.length,
      log: [...this.log]
    };
  }
}
