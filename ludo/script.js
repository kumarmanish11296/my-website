const COLORS = ['red', 'green', 'yellow', 'blue'];

// 52-step outer track coordinates (row, col)
const TRACK = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
  [14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0],[6,0]
];

const START_INDEX = { red: 0, green: 13, yellow: 26, blue: 39 };
const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const HOME_LANES = {
  red: [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  green: [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  yellow: [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
  blue: [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]]
};

const YARD_SPOTS = {
  red: [[1,1],[1,4],[4,1],[4,4]],
  green: [[1,10],[1,13],[4,10],[4,13]],
  yellow: [[10,10],[10,13],[13,10],[13,13]],
  blue: [[10,1],[10,4],[13,1],[13,4]]
};

let state = {
  mode: '4p',
  ownerMap: { red: 'Player 1', green: 'Player 2', yellow: 'Player 3', blue: 'Player 4' },
  turnIdx: 0,
  dice: 0,
  rolled: false,
  tokens: {} // color: [pos, pos, pos, pos] (-1 yard, 0..50 track, 51..56 home lane, 56 finished)
};

function selectMode(mode) {
  state.mode = mode;
  document.getElementById('btn-mode-4p').classList.toggle('active', mode === '4p');
  document.getElementById('btn-mode-2p').classList.toggle('active', mode === '2p');
  document.getElementById('partnership-config').classList.toggle('hidden', mode !== '2p');
  if (mode === '2p') renderP2Badges();
}

function syncPartners(changed) {
  const checked = Array.from(document.querySelectorAll('.house-checks input:checked'));
  if (checked.length > 2) {
    changed.checked = false;
  }
  renderP2Badges();
}

function renderP2Badges() {
  const p1Selected = Array.from(document.querySelectorAll('.house-checks input:checked')).map(i => i.value);
  const p2 = COLORS.filter(c => !p1Selected.includes(c));
  const container = document.getElementById('p2-houses');
  container.innerHTML = p2.map(c => `<span class="chip ${c}">${c.toUpperCase()}</span>`).join('');
}

function startGame() {
  if (state.mode === '2p') {
    const p1 = Array.from(document.querySelectorAll('.house-checks input:checked')).map(i => i.value);
    if (p1.length !== 2) {
      alert('Please select exactly 2 houses for Player 1.');
      return;
    }
    COLORS.forEach(c => {
      state.ownerMap[c] = p1.includes(c) ? 'Player 1' : 'Player 2';
    });
  } else {
    state.ownerMap = { red: 'Player 1', green: 'Player 2', yellow: 'Player 3', blue: 'Player 4' };
  }

  state.turnIdx = 0;
  state.dice = 0;
  state.rolled = false;
  COLORS.forEach(c => { state.tokens[c] = [-1, -1, -1, -1]; });

  document.getElementById('setup-panel').classList.add('hidden');
  document.getElementById('game-panel').classList.remove('hidden');

  buildBoard();
  render();
}

function resetToSetup() {
  document.getElementById('game-panel').classList.add('hidden');
  document.getElementById('setup-panel').classList.remove('hidden');
}

function buildBoard() {
  const board = document.getElementById('ludo-board');
  board.innerHTML = '';

  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.id = `cell-${r}-${c}`;

      // Yards
      if (r < 6 && c < 6) cell.classList.add((r > 0 && r < 5 && c > 0 && c < 5) ? 'yard-inner' : 'yard-red');
      else if (r < 6 && c > 8) cell.classList.add((r > 0 && r < 5 && c > 9 && c < 14) ? 'yard-inner' : 'yard-green');
      else if (r > 8 && c > 8) cell.classList.add((r > 9 && r < 14 && c > 9 && c < 14) ? 'yard-inner' : 'yard-yellow');
      else if (r > 8 && c < 6) cell.classList.add((r > 9 && r < 14 && c > 0 && c < 5) ? 'yard-inner' : 'yard-blue');
      // Center home
      else if (r >= 6 && r <= 8 && c >= 6 && c <= 8) cell.classList.add('center-home');
      // Home lanes
      else if (r === 7 && c >= 1 && c <= 5) cell.classList.add('lane-red');
      else if (c === 7 && r >= 1 && r <= 5) cell.classList.add('lane-green');
      else if (r === 7 && c >= 9 && c <= 13) cell.classList.add('lane-yellow');
      else if (c === 7 && r >= 9 && r <= 13) cell.classList.add('lane-blue');

      board.appendChild(cell);
    }
  }

  SAFE_INDICES.forEach(idx => {
    const [r, c] = TRACK[idx];
    document.getElementById(`cell-${r}-${c}`).classList.add('safe');
  });
}

function getCoord(color, pos, tokenIdx) {
  if (pos === -1) return YARD_SPOTS[color][tokenIdx];
  if (pos <= 50) {
    const trackIdx = (START_INDEX[color] + pos) % 52;
    return TRACK[trackIdx];
  }
  return HOME_LANES[color][pos - 51];
}

function canMove(color, pos) {
  if (pos === -1) return state.dice === 6;
  return pos + state.dice <= 56;
}

function rollDice() {
  if (state.rolled) return;
  state.dice = Math.floor(Math.random() * 6) + 1;
  state.rolled = true;
  document.getElementById('dice').textContent = ['','⚀','⚁','⚂','⚃','⚄','⚅'][state.dice];

  const color = COLORS[state.turnIdx];
  const movable = state.tokens[color].some(pos => canMove(color, pos));

  if (!movable) {
    setStatus(`No valid moves for ${color.toUpperCase()}. Skipping turn.`);
    setTimeout(nextTurn, 900);
  } else {
    setStatus(`Select a glowing ${color.toUpperCase()} token to move ${state.dice}.`);
  }
  render();
}

function moveToken(color, tokenIdx) {
  if (!state.rolled || color !== COLORS[state.turnIdx]) return;
  const pos = state.tokens[color][tokenIdx];
  if (!canMove(color, pos)) return;

  const newPos = pos === -1 ? 0 : pos + state.dice;
  state.tokens[color][tokenIdx] = newPos;

  // Capture logic (partners do NOT capture each other)
  let captured = false;
  if (newPos <= 50) {
    const globalIdx = (START_INDEX[color] + newPos) % 52;
    if (!SAFE_INDICES.has(globalIdx)) {
      COLORS.forEach(other => {
        if (other === color) return;
        if (state.ownerMap[other] === state.ownerMap[color]) return; // Partnership protection
        state.tokens[other].forEach((oPos, oIdx) => {
          if (oPos >= 0 && oPos <= 50 && (START_INDEX[other] + oPos) % 52 === globalIdx) {
            state.tokens[other][oIdx] = -1;
            captured = true;
          }
        });
      });
    }
  }

  // Check win
  if (state.tokens[color].every(p => p === 56)) {
    const winnerOwner = state.ownerMap[color];
    setStatus(`🏆 ${winnerOwner} (${color.toUpperCase()}) finished all tokens!`);
    state.rolled = false;
    render();
    return;
  }

  state.rolled = false;
  if (state.dice === 6 || captured) {
    setStatus(captured ? 'Captured! Roll again.' : 'Rolled a 6! Roll again.');
  } else {
    nextTurn();
  }
  render();
}

function nextTurn() {
  state.turnIdx = (state.turnIdx + 1) % 4;
  state.rolled = false;
  setStatus(`Roll the dice for ${COLORS[state.turnIdx].toUpperCase()}!`);
  render();
}

function setStatus(msg) {
  document.getElementById('status-msg').textContent = msg;
}

function render() {
  // Clear tokens
  document.querySelectorAll('.token').forEach(t => t.remove());

  const activeColor = COLORS[state.turnIdx];
  COLORS.forEach(color => {
    state.tokens[color].forEach((pos, idx) => {
      const [r, c] = getCoord(color, pos, idx);
      const cell = document.getElementById(`cell-${r}-${c}`);
      const tok = document.createElement('div');
      tok.className = `token ${color}`;
      if (state.rolled && color === activeColor && canMove(color, pos)) {
        tok.classList.add('movable');
      }
      tok.onclick = () => moveToken(color, idx);
      cell.appendChild(tok);
    });
  });

  // Update sidebar
  const badge = document.getElementById('turn-indicator');
  badge.textContent = activeColor.toUpperCase();
  badge.className = `turn-badge ${activeColor}`;
  document.getElementById('turn-owner').textContent = state.ownerMap[activeColor];

  const list = document.getElementById('progress-list');
  list.innerHTML = COLORS.map(c => {
    const homeCount = state.tokens[c].filter(p => p === 56).length;
    return `<li class="score-item"><span>${c.toUpperCase()} (${state.ownerMap[c]})</span><strong>${homeCount}/4</strong></li>`;
  }).join('');
}

// Initialize default badges
renderP2Badges();
// Control / roll dice with Enter key
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;

  const gameVisible = !document.getElementById('game-panel').classList.contains('hidden');
  if (!gameVisible) return;

  e.preventDefault();

  if (!state.rolled) {
    rollDice();
  } else {
    // Optional convenience: if only one token can move, auto-move it on Enter
    const activeColor = COLORS[state.turnIdx];
    const movableIndices = state.tokens[activeColor]
      .map((pos, idx) => (canMove(activeColor, pos) ? idx : -1))
      .filter(idx => idx !== -1);

    if (movableIndices.length === 1) {
      moveToken(activeColor, movableIndices[0]);
    }
  }
});
