/**
 * Represents the game world, managing all game objects, collisions, and rendering.
 * @extends CollisionHandler
 */
class World extends CollisionHandler {
  character = new Character();
  level = level1;
  canvas;
  ctx;
  keyboard;
  camera_x = 0;
  statusBar = new StatusBar();
  bottleBar = new BottleBar();
  bossBar = new EndbossBar();
  coinBar = new CoinBar();
  bossVisible = false;
  throwableObjects = [];
  throwCooldown = false;
  isWon = false;
  isRunning = true;
  isPaused = false;
  lastTime = 0;
  rafId = null;
  scheduledTimers = [];

  /**
   * Creates a new World instance, initializes the canvas and starts the game loop.
   * @param {HTMLCanvasElement} canvas - The canvas element to render on.
   * @param {Keyboard} keyboard - The keyboard input handler.
   */
  constructor(canvas, keyboard) {
    super();
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.canvas = canvas;
    this.keyboard = keyboard;
    this.setWorld();

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.gameLoop(ts));
  }

  /**
   * Schedules a callback after delayMs driven by the game loop (pauses and clears cleanly).
   * @param {Function} callback - Function to invoke when delay elapses.
   * @param {number} delayMs - Delay in milliseconds.
   */
  schedule(callback, delayMs) {
    this.scheduledTimers.push({ remaining: delayMs, callback });
  }

  /**
   * Advances and fires scheduled game-loop timers.
   * @param {number} dt - Delta time in milliseconds.
   */
  updateTimers(dt) {
    for (let i = this.scheduledTimers.length - 1; i >= 0; i--) {
      const timer = this.scheduledTimers[i];
      timer.remaining -= dt;
      if (timer.remaining <= 0) {
        this.scheduledTimers.splice(i, 1);
        timer.callback();
      }
    }
  }

  /**
   * Assigns the world reference to the character and all enemies.
   */
  setWorld() {
    this.character.world = this;
    this.level.enemies.forEach((enemy) => {
      enemy.world = this;
    });
  }

  /**
   * Main game loop running dynamically with the screen refresh rate
   * @param {number} timestamp - The current time in milliseconds
   */
  gameLoop(timestamp) {
    if (!this.isRunning) return;
    let dt = timestamp - this.lastTime;
    this.lastTime = timestamp;

    if (!this.isPaused && dt > 0) {
      dt = Math.min(dt, 50);
      this.update(dt);
      this.draw();
    }

    this.rafId = requestAnimationFrame((ts) => this.gameLoop(ts));
  }

  /**
   * Pauses or resumes the game loop cleanly (e.g. when tab goes to background).
   * @param {boolean} paused - Whether to pause the loop.
   */
  setPaused(paused) {
    this.isPaused = paused;
    if (!paused) {
      this.lastTime = performance.now();
    }
  }

  /**
   * Stops the game loop and clears all pending game timers.
   */
  stop() {
    this.isRunning = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.scheduledTimers = [];
  }

  /**
   * Updates the game logic for all objects
   * @param {number} dt - Clamped delta time in milliseconds since last frame
   */
  update(dt) {
    this.updateTimers(dt);

    if (this.character.update) this.character.update(dt);
    for (let i = 0; i < this.level.enemies.length; i++) {
      const e = this.level.enemies[i];
      if (e.update) e.update(dt);
    }
    for (let i = 0; i < this.level.clouds.length; i++) {
      const c = this.level.clouds[i];
      if (c.update) c.update(dt);
    }
    for (let i = 0; i < this.level.collectableObjects.length; i++) {
      const c = this.level.collectableObjects[i];
      if (c.update) c.update(dt);
    }
    for (let i = 0; i < this.throwableObjects.length; i++) {
      const t = this.throwableObjects[i];
      if (t.update) t.update(dt);
    }

    this.checkCollisions();
    this.checkThrowObjects();
    this.checkBottleCollisions();
    this.checkBottleHitsEnemy();
    this.checkBottleHitsGround();
    this.checkBossVisibility();
  }

  /**
   * Shows the Endboss health bar and plays sounds when the character reaches the boss zone.
   */
  checkBossVisibility() {
    if (this.character.x > 2300 && !this.bossVisible) {
      this.bossVisible = true;
      if (typeof soundManager !== "undefined") {
        soundManager.playEndbossGrowlSound();
        soundManager.playEndbossChickenSound();
      }
    }
  }

  /**
   * Checks if the player can throw a bottle and creates one if possible.
   */
  checkThrowObjects() {
    if (!this.canThrow()) return;
    let xOffset = this.character.otherDirection ? 0 : 100;
    let bottle = new ThrowableObject(
      this.character.x + xOffset,
      this.character.y + 100,
      this.character.otherDirection
    );
    this.throwableObjects.push(bottle);
    this.bottleBar.setPercentage(this.bottleBar.percentage - 10);
    this.throwCooldown = true;
    this.schedule(() => {
      this.throwCooldown = false;
    }, 2000);
  }

  /**
   * Checks whether the player is allowed to throw a bottle.
   * @returns {boolean} True if a bottle can be thrown.
   */
  canThrow() {
    return (
      this.keyboard.D &&
      !this.throwCooldown &&
      this.bottleBar.percentage > 0 &&
      !this.isWon
    );
  }

  /**
   * Main draw loop: renders only visible objects inside the camera viewport.
   */
  draw() {
    const camX = Math.round(this.camera_x);
    const viewLeft = -camX - 100;
    const viewRight = -camX + this.canvas.width + 100;

    this.ctx.translate(camX, 0);
    this.addObjectsToMap(this.level.backgroundObjects, viewLeft, viewRight);
    this.addObjectsToMap(this.level.clouds, viewLeft, viewRight);
    this.ctx.translate(-camX, 0);

    this.drawStatusBars();

    this.ctx.translate(camX, 0);
    this.drawGameObjects(viewLeft, viewRight);
    this.ctx.translate(-camX, 0);
  }

  /**
   * Draws all fixed status bars (health, bottles, coins, boss health).
   */
  drawStatusBars() {
    this.addToMap(this.statusBar);
    this.addToMap(this.bottleBar);
    this.addToMap(this.coinBar);
    if (this.bossVisible) {
      this.addToMap(this.bossBar);
    }
  }

  /**
   * Draws all dynamic game objects (character, enemies, collectables, thrown bottles).
   * @param {number} viewLeft - Left culling boundary in world coordinates.
   * @param {number} viewRight - Right culling boundary in world coordinates.
   */
  drawGameObjects(viewLeft, viewRight) {
    this.addToMap(this.character);
    this.addObjectsToMap(this.level.enemies, viewLeft, viewRight);
    this.addObjectsToMap(this.level.collectableObjects, viewLeft, viewRight);
    this.addObjectsToMap(this.throwableObjects, viewLeft, viewRight);
  }

  /**
   * Adds visible objects from an array to the canvas (frustum culled).
   * @param {DrawableObject[]} objects - The array of objects to draw.
   * @param {number} viewLeft - Left culling boundary.
   * @param {number} viewRight - Right culling boundary.
   */
  addObjectsToMap(objects, viewLeft, viewRight) {
    for (let i = 0; i < objects.length; i++) {
      const o = objects[i];
      if (o.x + o.width >= viewLeft && o.x <= viewRight) {
        this.addToMap(o);
      }
    }
  }

  /**
   * Adds a single object to the canvas, handling mirrored rendering without save/restore overhead.
   * @param {DrawableObject} mo - The object to draw.
   */
  addToMap(mo) {
    if (mo.otherDirection) {
      const offsetX = mo.x + mo.width;
      const origX = mo.x;
      this.ctx.translate(offsetX, 0);
      this.ctx.scale(-1, 1);
      mo.x = 0;
      mo.draw(this.ctx);
      mo.x = origX;
      this.ctx.scale(-1, 1);
      this.ctx.translate(-offsetX, 0);
    } else {
      mo.draw(this.ctx);
    }
  }

  /**
   * Triggers the game over screen via the global function.
   */
  showGameOverScreen() {
    if (typeof showGameOver === "function") {
      showGameOver();
    }
  }

  /**
   * Checks if the Endboss is dead.
   * @returns {boolean} True if the Endboss has been defeated.
   */
  isEndbossDead() {
    let endboss = this.level.enemies.find((e) => e instanceof Endboss);
    return endboss ? endboss.isDead : false;
  }

  /**
   * Checks if the Endboss is dead and shows the win screen if so.
   */
  checkWinCondition() {
    if (this.isWon) return;
    if (this.isEndbossDead()) {
      this.isWon = true;
      this.schedule(() => {
        showWin();
      }, 500);
    }
  }
}
