import React, { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';

const GAME_WIDTH = 600;
const GAME_HEIGHT = 800;
const PLAYER_WIDTH = 40;
const PLAYER_HEIGHT = 40;
const ALIEN_WIDTH = 40;
const ALIEN_HEIGHT = 40;
const BULLET_WIDTH = 6;
const BULLET_HEIGHT = 15;

const INITIAL_PLAYER_POS = { x: GAME_WIDTH / 2 - PLAYER_WIDTH / 2, y: GAME_HEIGHT - 60 };
const PLAYER_SPEED = 5; // pixels per frame
const PROJECTILE_SPEED = 7;
const ALIEN_ROWS = 2;
const ALIEN_COLS = 5;
const ALIEN_SPACING = 60; // Distance between centers

function App() {
  const [gameState, setGameState] = useState('START'); // START, PLAYING, GAMEOVER
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [highScore, setHighScore] = useState(() => {
    return parseInt(localStorage.getItem('spaceShooterHighScore') || '0', 10);
  });

  // Mutable game state for the loop
  const stateRef = useRef({
    playerX: INITIAL_PLAYER_POS.x,
    projectiles: [], // { x, y, type: 'PLAYER'|'ENEMY', id }
    enemies: [], // { x, y, id }
    enemyDirection: 1, // 1 for right, -1 for left
    alienSpeed: 1, // Base speed
    lastEnemyShot: 0, // Timestamp
    keys: { ArrowLeft: false, ArrowRight: false, Space: false },
    lastShotTime: 0,
    frameCount: 0
  });

  // Force re-render
  const [, setTick] = useState(0);

  const initGame = (currentLevel = 1, currentScore = 0) => {
    const enemies = [];
    const startX = 50;
    const startY = 80;
    
    for (let row = 0; row < ALIEN_ROWS; row++) {
      for (let col = 0; col < ALIEN_COLS; col++) {
        enemies.push({
          x: startX + col * ALIEN_SPACING,
          y: startY + row * ALIEN_SPACING,
          id: `alien-${row}-${col}-${Date.now()}`
        });
      }
    }

    stateRef.current = {
      ...stateRef.current,
      playerX: INITIAL_PLAYER_POS.x,
      projectiles: [],
      enemies,
      enemyDirection: 1,
      alienSpeed: 1 + (currentLevel * 0.5),
      lastEnemyShot: 0,
      frameCount: 0
    };
    
    setScore(currentScore);
    setLevel(currentLevel);
    setGameState('PLAYING');
  };

  const handleKeyDown = useCallback((e) => {
    if (stateRef.current.keys.hasOwnProperty(e.code)) {
      stateRef.current.keys[e.code] = true;
    }
  }, []);

  const handleKeyUp = useCallback((e) => {
    if (stateRef.current.keys.hasOwnProperty(e.code)) {
      stateRef.current.keys[e.code] = false;
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);

  // Main Game Loop
  useEffect(() => {
    let animationFrameId;

    const loop = (time) => {
      if (gameState === 'PLAYING') {
        const state = stateRef.current;
        
        // 1. Player Movement
        if (state.keys.ArrowLeft) {
          state.playerX = Math.max(0, state.playerX - PLAYER_SPEED);
        }
        if (state.keys.ArrowRight) {
          state.playerX = Math.min(GAME_WIDTH - PLAYER_WIDTH, state.playerX + PLAYER_SPEED);
        }

        // 2. Player Shooting
        if (state.keys.Space) {
          if (time - state.lastShotTime > 300) { // Cooldown 300ms
             state.projectiles.push({
               x: state.playerX + PLAYER_WIDTH / 2 - BULLET_WIDTH / 2,
               y: INITIAL_PLAYER_POS.y,
               type: 'PLAYER',
               id: `p-${Date.now()}`
             });
             state.lastShotTime = time;
          }
        }

        // 3. Enemy Logic
        let hitEdge = false;
        // Check edges first
        state.enemies.forEach(alien => {
          if ((alien.x <= 0 && state.enemyDirection === -1) || 
              (alien.x + ALIEN_WIDTH >= GAME_WIDTH && state.enemyDirection === 1)) {
            hitEdge = true;
          }
        });

        if (hitEdge) {
          state.enemyDirection *= -1;
          state.enemies.forEach(alien => {
            alien.y += 20; // Drop down
          });
        }

        // Move Enemies
        state.enemies.forEach(alien => {
          alien.x += state.alienSpeed * state.enemyDirection;
        });

        // Alien Shooting
        // Chance to shoot increases with level. Basic chance 0.01 per frame per living alien is too high.
        // Let's do a global throttle.
        if (time - state.lastEnemyShot > Math.max(500, 2000 - level * 200)) {
           if (state.enemies.length > 0) {
             const shooter = state.enemies[Math.floor(Math.random() * state.enemies.length)];
             state.projectiles.push({
               x: shooter.x + ALIEN_WIDTH / 2 - BULLET_WIDTH / 2,
               y: shooter.y + ALIEN_HEIGHT,
               type: 'ENEMY',
               id: `e-${Date.now()}`
             });
             state.lastEnemyShot = time;
           }
        }

        // 4. Projectile Movement
        state.projectiles.forEach(p => {
          if (p.type === 'PLAYER') {
            p.y -= PROJECTILE_SPEED;
          } else {
            p.y += PROJECTILE_SPEED;
          }
        });

        // Remove off-screen projectiles
        state.projectiles = state.projectiles.filter(p => p.y > -20 && p.y < GAME_HEIGHT + 20);

        // 5. Collision Detection
        // Player Bullet hits Enemy
        const nextEnemies = [];
        const enemiesHit = new Set();
        
        state.enemies.forEach(alien => {
          let hit = false;
          // Check collision with player projectiles
          for (let i = 0; i < state.projectiles.length; i++) {
            const p = state.projectiles[i];
            if (p.type === 'PLAYER' && !p.markedForDeletion) {
              if (
                p.x < alien.x + ALIEN_WIDTH &&
                p.x + BULLET_WIDTH > alien.x &&
                p.y < alien.y + ALIEN_HEIGHT &&
                p.y + BULLET_HEIGHT > alien.y
              ) {
                hit = true;
                p.markedForDeletion = true;
                setScore(prev => prev + 10);
                break;
              }
            }
          }
          if (!hit) nextEnemies.push(alien);
        });

        // Filter projectiles that hit something
        state.projectiles = state.projectiles.filter(p => !p.markedForDeletion);
        state.enemies = nextEnemies;

        // Check Logic for Game Over / Level Up
        // Level Up
        if (state.enemies.length === 0) {
          initGame(level + 1, score + 100); // Level bonus
          return; // Skip rest of frame to reset
        }

        // Game Over Conditions
        let gameOver = false;
        
        // 1. Enemy Bullet hits Player
        // 2. Enemy Body hits Player
        const playerRect = { 
          x: state.playerX, 
          y: INITIAL_PLAYER_POS.y, 
          w: PLAYER_WIDTH, 
          h: PLAYER_HEIGHT 
        };

        state.projectiles.forEach(p => {
           if (p.type === 'ENEMY') {
             if (
               p.x < playerRect.x + playerRect.w &&
               p.x + BULLET_WIDTH > playerRect.x &&
               p.y < playerRect.y + playerRect.h &&
               p.y + BULLET_HEIGHT > playerRect.y
             ) {
               gameOver = true;
             }
           }
        });

        state.enemies.forEach(alien => {
           // Body collision
           if (
             alien.x < playerRect.x + playerRect.w &&
             alien.x + ALIEN_WIDTH > playerRect.x &&
             alien.y < playerRect.y + playerRect.h &&
             alien.y + ALIEN_HEIGHT > playerRect.y
           ) {
             gameOver = true;
           }
           // Bottom of screen
           if (alien.y + ALIEN_HEIGHT >= GAME_HEIGHT) {
             gameOver = true;
           }
        });

        if (gameOver) {
          setGameState('GAMEOVER');
          setHighScore(prev => {
             const newHigh = Math.max(prev, score);
             localStorage.setItem('spaceShooterHighScore', newHigh);
             return newHigh;
          });
        } else {
             setTick(t => t + 1); // Trigger render
             animationFrameId = requestAnimationFrame(loop);
        }
      }
    };

    if (gameState === 'PLAYING') {
      animationFrameId = requestAnimationFrame(loop);
    }
    
    return () => cancelAnimationFrame(animationFrameId);
  }, [gameState, level, score]); // Dependencies for restarting loop


  return (
    <div className="game-container">
      <div className="hud">
        <span>SCORE: {score}</span>
        <span>LEVEL: {level}</span>
        <span>HIGH SCORE: {highScore}</span>
      </div>

      <div className="game-area" style={{ width: GAME_WIDTH, height: GAME_HEIGHT }}>
        {gameState === 'START' && (
          <div className="overlay">
            <h1>SPACE SHOOTER</h1>
            <p className="blink">PRESS START</p>
            <button onClick={() => initGame()}>START GAME</button>
            <div className="controls-info">
              <p>← → to Move</p>
              <p>SPACE to Shoot</p>
            </div>
          </div>
        )}

        {gameState === 'GAMEOVER' && (
          <div className="overlay">
            <h1 className="red-text">GAME OVER</h1>
            <h2>FINAL SCORE: {score}</h2>
            <button onClick={() => initGame(1, 0)}>PLAY AGAIN</button>
          </div>
        )}

        {/* Player */}
        <div 
          className="entity player"
          style={{ 
            left: stateRef.current.playerX, 
            top: INITIAL_PLAYER_POS.y,
            width: PLAYER_WIDTH,
            height: PLAYER_HEIGHT
          }}
        >
          🚀
        </div>

        {/* Enemies */}
        {stateRef.current.enemies.map(alien => (
          <div 
             key={alien.id}
             className="entity alien"
             style={{
               left: alien.x,
               top: alien.y,
               width: ALIEN_WIDTH,
               height: ALIEN_HEIGHT
             }}
          >
            👾
          </div>
        ))}

        {/* Projectiles */}
        {stateRef.current.projectiles.map(p => (
          <div
            key={p.id}
            className={`entity projectile ${p.type.toLowerCase()}`}
            style={{
              left: p.x,
              top: p.y,
              width: BULLET_WIDTH,
              height: BULLET_HEIGHT
            }}
          />
        ))}

      </div>
    </div>
  );
}

export default App;
