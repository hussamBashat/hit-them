// شبكة مرنة: كل رأس شبكة له نابض خاص، فيتموّج الجلد مع الضربة وينتفخ موضع الإصابة
import { MeshPlane, Texture, CanvasSource } from 'pixi.js';

export class SoftMesh {
  constructor(canvas, nx, ny, { stiffness = 240, damping = 11 } = {}) {
    this.source = new CanvasSource({ resource: canvas });
    this.texture = new Texture({ source: this.source });
    this.mesh = new MeshPlane({ texture: this.texture, verticesX: nx, verticesY: ny });
    this.buffer = this.mesh.geometry.getBuffer('aPosition');
    this.base = Float32Array.from(this.buffer.data);
    this.off = new Float32Array(this.base.length);
    this.vel = new Float32Array(this.base.length);
    this.static = new Float32Array(this.base.length);
    this.k = stiffness; this.c = damping;
    this.active = true;
  }

  refreshTexture() { this.source.update(); }

  /** دفعة لحظية حول نقطة (بإحداثيات القماش) */
  poke(x, y, radius, fx, fy, pinch = 0) {
    for (let i = 0; i < this.base.length; i += 2) {
      const dx = this.base[i] - x, dy = this.base[i + 1] - y;
      const d = Math.hypot(dx, dy);
      if (d > radius) continue;
      const w = (1 - d / radius) ** 2;
      this.vel[i] += fx * w - (d ? (dx / d) * pinch * w : 0);
      this.vel[i + 1] += fy * w - (d ? (dy / d) * pinch * w : 0);
    }
    this.active = true;
  }

  /** تورمات دائمة: [{x,y,r,amp}] */
  setBulges(list) {
    this.static.fill(0);
    for (const { x, y, r, amp } of list) {
      for (let i = 0; i < this.base.length; i += 2) {
        const dx = this.base[i] - x, dy = this.base[i + 1] - y;
        const d = Math.hypot(dx, dy);
        const u = d / r;
        if (u > 2.2 || d === 0) continue;
        const push = amp * u * Math.exp(1 - u * u);
        this.static[i] += (dx / d) * push;
        this.static[i + 1] += (dy / d) * push;
      }
    }
    this.active = true;
  }

  update(dt) {
    if (!this.active) return;
    const n = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / n;
    let energy = 0;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < this.off.length; i++) {
        this.vel[i] += (-this.off[i] * this.k - this.vel[i] * this.c) * h;
        this.off[i] += this.vel[i] * h;
      }
    }
    const out = this.buffer.data;
    for (let i = 0; i < out.length; i++) {
      out[i] = this.base[i] + this.static[i] + this.off[i];
      energy += Math.abs(this.vel[i]) + Math.abs(this.off[i]);
    }
    this.buffer.update();
    if (energy < 0.5) this.active = false;
  }

  destroy() {
    this.mesh.destroy();
    this.texture.destroy(true);
  }
}
