const express = require('express');
const app = express();
const path = require('path');
const http = require('http').Server(app);
const io = require('socket.io')(http);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
    res.render('index', { title: 'Ludo Multiplayer' });
});

let gameState = {
    players: ['red', 'green', 'yellow', 'blue'],
    turnIndex: 0,
    turn: 'red',
    diceValue: 1,
    hasRolled: false,
    message: "Game started! Red's turn.",
    tokens: {
        red: [-1, -1, -1, -1],
        green: [-1, -1, -1, -1],
        yellow: [-1, -1, -1, -1],
        blue: [-1, -1, -1, -1]
    }
};

const startOffsets = { red: 0, green: 13, yellow: 26, blue: 39 };
const globalSafeSpots = [0, 8, 13, 21, 26, 34, 39, 47];

function getGlobalIndex(color, relativePos) {
    if (relativePos < 0 || relativePos > 50) return null;
    return (startOffsets[color] + relativePos) % 52;
}

function canMove(color, dice, tPos) {
    if (tPos === -1 && dice === 6) return true;
    if (tPos >= 0 && tPos + dice <= 56) return true;
    return false;
}

function hasAnyValidMove(color, dice) {
    return gameState.tokens[color].some(tPos => canMove(color, dice, tPos));
}

function checkCapture(movingColor, movingTokenIndex) {
    const tPos = gameState.tokens[movingColor][movingTokenIndex];
    const globalPos = getGlobalIndex(movingColor, tPos);

    if (globalPos === null || globalSafeSpots.includes(globalPos)) return false;

    let captured = false;
    for (const color of gameState.players) {
        if (color === movingColor) continue;

        for (let i = 0; i < 4; i++) {
            const oppPos = gameState.tokens[color][i];
            const oppGlobal = getGlobalIndex(color, oppPos);
            if (oppGlobal === globalPos) {
                // Capture!
                gameState.tokens[color][i] = -1;
                captured = true;
                gameState.message = `${movingColor.toUpperCase()} captured ${color.toUpperCase()}!`;
            }
        }
    }
    return captured;
}

function nextTurn() {
    gameState.hasRolled = false;
    gameState.turnIndex = (gameState.turnIndex + 1) % 4;
    gameState.turn = gameState.players[gameState.turnIndex];
    gameState.message = `${gameState.turn.toUpperCase()}'s turn. Roll the dice!`;
}

io.on('connection', (socket) => {
    console.log('Player connected:', socket.id);
    socket.emit('gameState', gameState);

    socket.on('rollDice', () => {
        if (gameState.hasRolled) return; // Already rolled

        gameState.diceValue = Math.floor(Math.random() * 6) + 1;
        gameState.hasRolled = true;
        gameState.message = `${gameState.turn.toUpperCase()} rolled ${gameState.diceValue}.`;

        if (!hasAnyValidMove(gameState.turn, gameState.diceValue)) {
            gameState.message += " No valid moves. Next player!";
            setTimeout(() => {
                nextTurn();
                io.emit('gameState', gameState);
            }, 1500);
        }

        io.emit('gameState', gameState);
    });

    socket.on('moveToken', (data) => {
        const { color, index } = data;

        if (!gameState.hasRolled || gameState.turn !== color) return;

        let tPos = gameState.tokens[color][index];
        let dice = gameState.diceValue;

        if (!canMove(color, dice, tPos)) return;

        // Move the token
        if (tPos === -1 && dice === 6) {
            gameState.tokens[color][index] = 0;
            gameState.message = `${color.toUpperCase()} token out of base!`;
        } else {
            gameState.tokens[color][index] += dice;
            if (gameState.tokens[color][index] === 56) {
                gameState.message = `${color.toUpperCase()} scored a token!`;
            }
        }

        // Check capture
        let captured = checkCapture(color, index);

        // Turn logic
        if (dice === 6 || captured || gameState.tokens[color][index] === 56) {
            gameState.hasRolled = false; // Bonus turn
            gameState.message += ` Bonus roll!`;
        } else {
            nextTurn();
        }

        io.emit('gameState', gameState);
    });

    socket.on('restartGame', () => {
        gameState = {
            players: ['red', 'green', 'yellow', 'blue'],
            turnIndex: 0,
            turn: 'red',
            diceValue: 1,
            hasRolled: false,
            message: "Game restarted! Red's turn.",
            tokens: {
                red: [-1, -1, -1, -1],
                green: [-1, -1, -1, -1],
                yellow: [-1, -1, -1, -1],
                blue: [-1, -1, -1, -1]
            }
        };
        io.emit('gameState', gameState);
    });
});

const PORT = 3000;
http.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
