/**
 * @file canvas-city.js
 * @description HTML5 Canvas rendering engine for Night City Pro background.
 * Renders skyline silhouettes, lit windows, rain particles, glowing moon,
 * smooth dusk-to-dawn day/night cycle, and low-power toggle support.
 */

export class CanvasCity {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.isLowPower = false;
    this.animId = null;
    this.time = 0;
    this.buildings = [];
    this.raindrops = [];
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    this.initSize();
    this.initBuildings();
    this.initRain();

    window.addEventListener('resize', () => {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.initSize();
      this.initBuildings();
    });
  }

  initSize() {
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  initBuildings() {
    this.buildings = [];
    let x = 0;
    while (x < this.width) {
      const w = 40 + Math.random() * 80;
      const h = 150 + Math.random() * 350;
      const windows = [];
      // Generate lit windows grid
      for (let wy = 30; wy < h - 20; wy += 25) {
        for (let wx = 10; wx < w - 10; wx += 15) {
          if (Math.random() > 0.4) {
            windows.push({ x: wx, y: wy, lit: Math.random() > 0.3, flickerRate: 0.01 + Math.random() * 0.03 });
          }
        }
      }
      this.buildings.push({ x, w, h, windows });
      x += w - 5; // slight overlap
    }
  }

  initRain() {
    this.raindrops = [];
    for (let i = 0; i < 150; i++) {
      this.raindrops.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        length: 15 + Math.random() * 20,
        speed: 8 + Math.random() * 12
      });
    }
  }

  setLowPower(enabled) {
    this.isLowPower = enabled;
    if (this.isLowPower) {
      cancelAnimationFrame(this.animId);
      this.ctx.clearRect(0, 0, this.width, this.height);
    } else {
      this.start();
    }
  }

  start() {
    if (this.isLowPower) return;
    const render = () => {
      this.update();
      this.draw();
      this.animId = requestAnimationFrame(render);
    };
    render();
  }

  update() {
    this.time += 0.005;
    // Update rain
    this.raindrops.forEach(drop => {
      drop.y += drop.speed;
      drop.x -= 1;
      if (drop.y > this.height) {
        drop.y = -20;
        drop.x = Math.random() * this.width;
      }
    });

    // Flicker windows
    this.buildings.forEach(b => {
      b.windows.forEach(win => {
        if (Math.random() < win.flickerRate) {
          win.lit = !win.lit;
        }
      });
    });
  }

  draw() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    // Dusk to dawn sky gradient based on time cycle
    const cycle = (Math.sin(this.time * 0.2) + 1) / 2; // 0 to 1
    const skyGradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
    skyGradient.addColorStop(0, `rgb(${10 + cycle * 20}, ${11 + cycle * 30}, ${16 + cycle * 50})`);
    skyGradient.addColorStop(1, `rgb(${22 + cycle * 40}, ${25 + cycle * 40}, ${43 + cycle * 60})`);
    this.ctx.fillStyle = skyGradient;
    this.ctx.fillRect(0, 0, this.width, this.height);

    // Glowing Moon
    const moonX = this.width * 0.75;
    const moonY = this.height * 0.2;
    const moonGlow = this.ctx.createRadialGradient(moonX, moonY, 10, moonX, moonY, 80);
    moonGlow.addColorStop(0, 'rgba(0, 240, 255, 0.25)');
    moonGlow.addColorStop(1, 'rgba(0, 240, 255, 0)');
    this.ctx.fillStyle = moonGlow;
    this.ctx.beginPath();
    this.ctx.arc(moonX, moonY, 80, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.fillStyle = '#E2E8F0';
    this.ctx.beginPath();
    this.ctx.arc(moonX, moonY, 25, 0, Math.PI * 2);
    this.ctx.fill();

    // Skyline Buildings
    this.buildings.forEach(b => {
      this.ctx.fillStyle = '#0F1221';
      this.ctx.fillRect(b.x, this.height - b.h, b.w, b.h);

      // Windows
      b.windows.forEach(win => {
        this.ctx.fillStyle = win.lit ? '#FFB800' : '#1E293B';
        this.ctx.fillRect(b.x + win.x, this.height - b.h + win.y, 6, 10);
      });
    });

    // Rain
    this.ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
    this.ctx.lineWidth = 1.5;
    this.raindrops.forEach(drop => {
      this.ctx.beginPath();
      this.ctx.moveTo(drop.x, drop.y);
      this.ctx.lineTo(drop.x - 2, drop.y + drop.length);
      this.ctx.stroke();
    });
  }
}
