document.addEventListener('DOMContentLoaded', () => {
    const socket = io();
    const board = document.getElementById('board');
    const rollButton = document.getElementById('roll-button');
    const diceElement = document.getElementById('dice');
    const statusElement = document.getElementById('status');
    const messagesElement = document.getElementById('messages');
    const diceFaces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

    let localState = {
        turn: 'red',
        diceValue: 1,
        hasRolled: false,
        tokens: { red: [], green: [], yellow: [], blue: [] }
    };

    const colorMap = {
        'red': '#e74c3c',
        'green': '#2ecc71',
        'yellow': '#f1c40f',
        'blue': '#3498db'
    };

    // --- Path Logic ---
    const pathMap = { red: [], green: [], yellow: [], blue: [] };
    const mainPath = [
        [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
        [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
        [0, 7], [0, 8],
        [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
        [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
        [7, 14], [8, 14],
        [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
        [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
        [14, 7], [14, 6],
        [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
        [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
        [7, 0], [6, 0]
    ];
    const startOffsets = { red: 0, green: 13, yellow: 26, blue: 39 };
    const homeStretches = {
        red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
        green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
        yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
        blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
    };

    ['red', 'green', 'yellow', 'blue'].forEach(color => {
        let path = [];
        let start = startOffsets[color];
        for (let i = 0; i <= 50; i++) path.push(mainPath[(start + i) % 52]);
        path = path.concat(homeStretches[color]);
        path.push([7, 7]); // Home
        pathMap[color] = path;
    });


    // --- Board Generation ---
    function createBoard() {
        board.innerHTML = '';

        for (let row = 0; row < 15; row++) {
            for (let col = 0; col < 15; col++) {
                const cell = document.createElement('div');
                cell.className = 'cell';
                cell.dataset.row = row;
                cell.dataset.col = col;

                // Color Safe Paths
                if (col === 7 && row > 0 && row < 6) cell.classList.add('bg-green');
                if (row === 7 && col > 0 && col < 6) cell.classList.add('bg-red');
                if (col === 7 && row > 8 && row < 14) cell.classList.add('bg-blue');
                if (row === 7 && col > 8 && col < 14) cell.classList.add('bg-yellow');

                // Star Spots (safe)
                if ((row === 6 && col === 1) || (row === 2 && col === 6)) cell.classList.add('start-red'); // red start & green star
                if ((row === 1 && col === 8) || (row === 6 && col === 12)) cell.classList.add('start-green'); // green start & yellow star
                if ((row === 8 && col === 13) || (row === 12 && col === 8)) cell.classList.add('start-yellow'); // yellow start & blue star
                if ((row === 13 && col === 6) || (row === 8 && col === 2)) cell.classList.add('start-blue'); // blue start & red star

                // Center
                if (row > 5 && row < 9 && col > 5 && col < 9) {
                    if (row === 7 && col === 7) cell.classList.add('center');
                }

                board.appendChild(cell);
            }
        }

        // Add 4 Home Bases
        addHomeBase('home-red', 'red');
        addHomeBase('home-green', 'green');
        addHomeBase('home-yellow', 'yellow');
        addHomeBase('home-blue', 'blue');
    }

    function addHomeBase(className, color) {
        const base = document.createElement('div');
        base.className = `home-base ${className}`;

        const inner = document.createElement('div');
        inner.className = 'base-inner';

        for (let i = 0; i < 4; i++) {
            const spot = document.createElement('div');
            spot.className = `token-spot ${color}`;

            // Tokens
            const token = document.createElement('div');
            token.className = `token t-${color}`;
            token.dataset.color = color;
            token.dataset.idx = i;

            // Interaction
            token.addEventListener('click', () => {
                // If it's my turn and I've rolled
                if (localState.turn === color && localState.hasRolled) {
                    socket.emit('moveToken', { color, index: i });
                }
            });

            spot.appendChild(token);
            inner.appendChild(spot);
        }

        base.appendChild(inner);
        board.appendChild(base);
    }

    createBoard();

    // --- Networking ---
    socket.on('gameState', (state) => {
        localState = state;
        updateUI();
    });

    rollButton.addEventListener('click', () => {
        if (!localState.hasRolled) {
            socket.emit('rollDice');
            animateDice(1, true); // Visual spinning
        }
    });

    const restartButton = document.getElementById('restart-button');
    if (restartButton) {
        restartButton.addEventListener('click', () => {
            socket.emit('restartGame');
        });
    }

    function animateDice(value, spinning = false) {
        if (spinning) {
            diceElement.classList.add('rolling');
        } else {
            diceElement.classList.remove('rolling');
            diceElement.textContent = diceFaces[value - 1] || diceFaces[0];
        }
    }

    function updateUI() {
        // Stop dice spin and show correct face
        animateDice(localState.diceValue, false);

        statusElement.textContent = `Turn: ${localState.turn.toUpperCase()}`;
        statusElement.style.backgroundColor = colorMap[localState.turn];

        messagesElement.textContent = localState.message || '';

        // Update Token Positions
        ['red', 'green', 'yellow', 'blue'].forEach(color => {
            if (!localState.tokens[color]) return;
            for (let i = 0; i < 4; i++) {
                const tPos = localState.tokens[color][i];
                const tokenEl = document.querySelector(`.token[data-color="${color}"][data-idx="${i}"]`);
                if (!tokenEl) continue;

                if (tPos === -1) {
                    // Back to base
                    const baseSpot = document.querySelector(`.home-base.home-${color} .base-inner .token-spot:nth-child(${i + 1})`);
                    if (tokenEl.parentElement !== baseSpot) {
                        baseSpot.appendChild(tokenEl);
                    }
                } else if (tPos === 56) {
                    // Center won
                    const center = document.querySelector('.cell.center');
                    if (tokenEl.parentElement !== center) {
                        center.appendChild(tokenEl);
                    }
                } else {
                    // On Board
                    const coord = pathMap[color][tPos];
                    if (coord) {
                        const cell = document.querySelector(`.cell[data-row="${coord[0]}"][data-col="${coord[1]}"]`);
                        if (cell && tokenEl.parentElement !== cell) {
                            cell.appendChild(tokenEl);
                        }
                    }
                }
            }
        });

        // Handle token sizes if multiple tokens overlap in a cell
        document.querySelectorAll('.cell').forEach(cell => {
            const tokensInside = cell.querySelectorAll('.token');
            if (tokensInside.length > 1 && !cell.classList.contains('center')) {
                tokensInside.forEach((t, i) => {
                    t.style.width = '50%';
                    t.style.height = '50%';
                    t.style.top = i >= 2 ? '50%' : '5%';
                    t.style.left = i % 2 === 1 ? '50%' : '5%';
                });
            } else {
                tokensInside.forEach((t) => {
                    t.style.width = '70%';
                    t.style.height = '70%';
                    t.style.top = '15%';
                    t.style.left = '15%';
                });
            }
        });
    }
});
