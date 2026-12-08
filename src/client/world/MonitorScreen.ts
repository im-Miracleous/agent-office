import * as THREE from 'three';
import type { AgentStatus } from '../types/office';

const STATUS_COLORS: Record<AgentStatus, string> = {
  idle: '#94a3b8',
  thinking: '#facc15',
  working: '#38bdf8',
  done: '#34d399',
  error: '#f87171',
};

/**
 * Renders live terminal/status output onto a 0..1 UV-mapped 3D monitor screen mesh.
 */
export class MonitorScreen {
  public readonly texture: THREE.CanvasTexture;
  public readonly material: THREE.MeshBasicMaterial;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private lines: string[] = [];
  private agentName: string;
  private provider: string;
  private status: AgentStatus;

  constructor(agentName: string, provider: string, initialStatus: AgentStatus, initialTask: string) {
    this.agentName = agentName;
    this.provider = provider;
    this.status = initialStatus;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 320;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D canvas context for MonitorScreen');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.MeshBasicMaterial({ map: this.texture });

    this.lines = [
      `$ agent --role "${agentName}" --provider ${provider.toLowerCase()}`,
      `>Task: ${initialTask}`,
      `>Status: ${initialStatus.toUpperCase()}`,
    ];
    this.redraw();
  }

  public setStatus(status: AgentStatus): void {
    this.status = status;
    this.redraw();
  }

  public pushLine(line: string): void {
    const wrapped = wrapText(line, 44);
    for (const segment of wrapped) {
      this.lines.push(segment);
    }
    if (this.lines.length > 7) {
      this.lines = this.lines.slice(this.lines.length - 7);
    }
    this.redraw();
  }

  private redraw(): void {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    // Dark IDE background
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, w, h);

    // Top window bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, 46);

    // Traffic light dots
    const dots = ['#ef4444', '#f59e0b', '#10b981'];
    dots.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(22 + idx * 18, 23, 6, 0, Math.PI * 2);
      ctx.fill();
    });

    // Agent title
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`${this.agentName} [${this.provider}]`, 88, 29);

    // Status pill on top-right
    const pillColor = STATUS_COLORS[this.status];
    ctx.fillStyle = pillColor;
    ctx.beginPath();
    ctx.arc(w - 115, 23, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 16px monospace';
    ctx.fillText(this.status.toUpperCase(), w - 100, 28);

    // Terminal lines
    ctx.font = '16px monospace';
    this.lines.forEach((line, i) => {
      if (line.startsWith('$')) {
        ctx.fillStyle = '#38bdf8';
      } else if (line.startsWith('>')) {
        ctx.fillStyle = '#a7f3d0';
      } else {
        ctx.fillStyle = '#cbd5e1';
      }
      ctx.fillText(line, 20, 82 + i * 31);
    });

    // Subtle bottom accent bar
    ctx.fillStyle = pillColor;
    ctx.fillRect(0, h - 6, w, 6);

    this.texture.needsUpdate = true;
  }
}

function wrapText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(' ');
  const out: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > maxChars) {
      if (current) out.push(current);
      current = word.slice(0, maxChars);
    } else {
      current = (current + ' ' + word).trim();
    }
  }
  if (current) out.push(current);
  return out;
}
