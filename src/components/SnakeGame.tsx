import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { Coordinate, Direction } from '../types';
import './SnakeGame.css';

const GRID_SIZE = 16;
const GAME_SPEED = 350;

const getRandomColor = () => {
    const letters = '0123456789ABCDEF';
    let color = '#';
    for (let i = 0; i < 6; i++) {
        color += letters[Math.floor(Math.random() * 16)];
    }
    return color;
};

export const SnakeGame: React.FC = () => {
    const [snake, setSnake] = useState<Coordinate[]>([{ x: 10, y: 10 }]);
    const [food, setFood] = useState<Coordinate>({ x: 15, y: 5 });
    const [direction, setDirection] = useState<Direction>('UP');
    const [gameOver, setGameOver] = useState<boolean>(false);
    const [isPaused, setIsPaused] = useState<boolean>(false);
    const [snakeColor, setSnakeColor] = useState<string>('#4caf50');
    const [lastMoveTime, setLastMoveTime] = useState<number>(0);

    // Use a ref to track direction to prevent rapid double-key presses reversing direction within one tick
    const directionRef = useRef<Direction>('UP');

    useEffect(() => {
        directionRef.current = direction;
    }, [direction]);


    // Improved food generation (actually checking)
    const getRandomPosition = () => {
        return {
            x: Math.floor(Math.random() * GRID_SIZE),
            y: Math.floor(Math.random() * GRID_SIZE)
        };
    };

    const resetGame = () => {
        setSnake([{ x: 10, y: 10 }]);
        setFood(getRandomPosition());
        setDirection('UP');
        directionRef.current = 'UP';
        setGameOver(false);
        setIsPaused(false);
        setSnakeColor('#4caf50');
    };

    const moveSnake = useCallback((manualDirection?: Direction) => {
        if (gameOver || isPaused) return;

        setSnake(prevSnake => {
            const head = prevSnake[0];
            const newHead = { ...head };

            const currentDir = manualDirection || directionRef.current;

            switch (currentDir) {
                case 'UP': newHead.y -= 1; break;
                case 'DOWN': newHead.y += 1; break;
                case 'LEFT': newHead.x -= 1; break;
                case 'RIGHT': newHead.x += 1; break;
            }

            // Check Wall Collision
            if (
                newHead.x < 0 ||
                newHead.x >= GRID_SIZE ||
                newHead.y < 0 ||
                newHead.y >= GRID_SIZE
            ) {
                setGameOver(true);
                return prevSnake;
            }

            // Check Self Collision
            if (prevSnake.some(segment => segment.x === newHead.x && segment.y === newHead.y)) {
                setGameOver(true);
                return prevSnake;
            }

            const newSnake = [newHead, ...prevSnake];

            // Check Food
            if (newHead.x === food.x && newHead.y === food.y) {
                // Ate food, don't pop tail (grow)
                // Respawn food
                // We need to setFood, but we are in setSnake. 
                // We can trigger an effect or setFood here? 
                // Side effects in state setter is bad practice? 
                // Better to handle in the main loop logic, but setState is pure?
                // Actually, we can just consume food and let an effect handle "if head==food spawn new".
                // Or just setFood via a separate call if we are sure.
                // But we can't call setFood inside setSnake updater.
                // Move logic outside?
                return newSnake;
            } else {
                newSnake.pop(); // Remove tail
                return newSnake;
            }
        });
    }, [gameOver, isPaused, food]);

    // Handle Food consumption side-effect
    useEffect(() => {
        if (snake[0].x === food.x && snake[0].y === food.y) {
            setSnakeColor(getRandomColor());
            setFood(() => {
                // Generate new food that isn't on snake
                let newPos = getRandomPosition();
                while (snake.some(s => s.x === newPos.x && s.y === newPos.y)) {
                    newPos = getRandomPosition();
                }
                return newPos;
            });
        }
    }, [snake, food]);

    useEffect(() => {
        const interval = setInterval(moveSnake, GAME_SPEED);
        return () => clearInterval(interval);
    }, [moveSnake, lastMoveTime]); // Reset interval on manual move

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            let newDir: Direction | null = null;
            switch (e.key) {
                case 'ArrowUp':
                    if (directionRef.current !== 'DOWN') newDir = 'UP';
                    break;
                case 'ArrowDown':
                    if (directionRef.current !== 'UP') newDir = 'DOWN';
                    break;
                case 'ArrowLeft':
                    if (directionRef.current !== 'RIGHT') newDir = 'LEFT';
                    break;
                case 'ArrowRight':
                    if (directionRef.current !== 'LEFT') newDir = 'RIGHT';
                    break;
            }
            if (newDir) {
                setDirection(newDir);
                directionRef.current = newDir;
                moveSnake(newDir);
                setLastMoveTime(Date.now());
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [moveSnake]);

    const handleDirectionClick = (newDir: Direction) => {
        if (gameOver) return;
        let valid = false;
        if (newDir === 'UP' && directionRef.current !== 'DOWN') valid = true;
        if (newDir === 'DOWN' && directionRef.current !== 'UP') valid = true;
        if (newDir === 'LEFT' && directionRef.current !== 'RIGHT') valid = true;
        if (newDir === 'RIGHT' && directionRef.current !== 'LEFT') valid = true;

        if (valid) {
            setDirection(newDir);
            directionRef.current = newDir;
            moveSnake(newDir);
            setLastMoveTime(Date.now());
        }
    };

    return (
        <div className="snake-game-container">
            <h1>Snake Game</h1>
            <div className="game-area">
                <div className="grid">
                    {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, index) => {
                        const x = index % GRID_SIZE;
                        const y = Math.floor(index / GRID_SIZE);
                        const isSnake = snake.some(s => s.x === x && s.y === y);
                        const isFood = food.x === x && food.y === y;
                        const isHead = snake[0].x === x && snake[0].y === y; // Optional: highlight head differently

                        return (
                            <div
                                key={`${x}-${y}`}
                                className={`cell ${isSnake ? 'snake' : ''} ${isFood ? 'food' : ''}`}
                                style={{ backgroundColor: isSnake ? snakeColor : undefined }}
                            >
                                {isHead && (
                                    <div className={`snake-head-container ${direction}`}>
                                        <div className="eye left"></div>
                                        <div className="eye right"></div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
                {gameOver && (
                    <div className="overlay">
                        <h2>Game Over!</h2>
                        <button onClick={resetGame}>Restart</button>
                    </div>
                )}
            </div>

            <div className="controls">
                <div className="control-row">
                    <button onClick={() => handleDirectionClick('UP')}>▲</button>
                </div>
                <div className="control-row">
                    <button onClick={() => handleDirectionClick('LEFT')}>◀</button>
                    <button onClick={() => handleDirectionClick('DOWN')}>▼</button>
                    <button onClick={() => handleDirectionClick('RIGHT')}>▶</button>
                </div>
            </div>
            <div className="score">Score: {snake.length - 1}</div>
        </div>
    );
};
