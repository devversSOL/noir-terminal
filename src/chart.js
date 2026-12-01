import { formatPrice } from "./format.js";

const AXIS_WIDTH = 76;
const TIME_HEIGHT = 22;
const MIN_BAR = 5;
const MAX_BAR = 16;

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export class CandleChart {
  constructor(canvas, { onHover } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onHover = onHover;
    this.candles = [];
    this.interval = "15m";
    this.hover = null;
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(canvas.parentElement);
    canvas.addEventListener("pointermove", (e) => this.handlePointer(e));
    canvas.addEventListener("pointerleave", () => { this.hover = null; this.draw(); this.onHover?.(null); });
  }

  setData(candles, interval) {
    this.candles = candles;
    this.interval = interval;
    this.hover = null;
    this.draw();
  }

  layout() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const width = Math.max(0, Math.floor(rect.width));
    const height = Math.max(0, Math.floor(rect.height));
    const plotW = Math.max(1, width - AXIS_WIDTH);
    const capacity = Math.max(1, Math.floor(plotW / MIN_BAR));
    const visible = this.candles.slice(-capacity);
    const step = Math.min(MAX_BAR, plotW / Math.max(visible.length, 1));
    return { width, height, plotW, plotH: height - TIME_HEIGHT, visible, step, offset: plotW - step * visible.length };
  }

  handlePointer(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const { visible, step, offset, plotW } = this.layout();
    if (!visible.length || x > plotW) { this.hover = null; this.draw(); this.onHover?.(null); return; }
    const index = Math.min(visible.length - 1, Math.max(0, Math.floor((x - offset) / step)));
    this.hover = { index, y };
    this.draw();
    this.onHover?.(visible[index]);
  }

  formatTime(unix) {
    const date = new Date(unix * 1000);
    if (this.interval === "1d" || this.interval === "4h") return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  }

  draw() {
    const { width, height, plotW, plotH, visible, step, offset } = this.layout();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.canvas.style.width = width + "px";
    this.canvas.style.height = height + "px";
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!visible.length || plotH <= 0) return;

    const colors = { grid: cssVar("--line"), text: cssVar("--muted"), up: cssVar("--up"), down: cssVar("--down"), accent: cssVar("--gold"), ivory: cssVar("--ivory"), surface: cssVar("--surface-2") };
    const mono = "500 11px 'IBM Plex Mono', ui-monospace, monospace";
    const volumeH = plotH * 0.18;
    const priceH = plotH - volumeH - 8;

    let high = Math.max(...visible.map((c) => c.high));
    let low = Math.min(...visible.map((c) => c.low));
    if (high === low) { high *= 1.01; low *= 0.99; }
    const pad = (high - low) * 0.1;
    high += pad; low -= pad;
    const y = (price) => 8 + (1 - (price - low) / (high - low)) * (priceH - 8);
    const maxVolume = Math.max(...visible.map((c) => c.volume || 0), 1e-18);

    ctx.font = mono;
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const price = low + ((high - low) * i) / 4;
      const gy = Math.round(y(price)) + 0.5;
      ctx.strokeStyle = colors.grid;
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(plotW, gy); ctx.stroke();
      ctx.fillStyle = colors.text;
      ctx.fillText(formatPrice(price), plotW + 10, gy);
    }

    const labelEvery = Math.max(1, Math.ceil(visible.length / Math.max(2, Math.floor(plotW / 110))));
    ctx.textAlign = "center";
    visible.forEach((c, i) => {
      if ((visible.length - 1 - i) % labelEvery !== 0) return;
      const cx = offset + i * step + step / 2;
      if (cx < 24 || cx > plotW - 24) return;
      ctx.fillStyle = colors.text;
      ctx.fillText(this.formatTime(c.time), cx, plotH + TIME_HEIGHT / 2);
    });
    ctx.textAlign = "left";

    const body = Math.max(1, Math.floor(step * 0.62));
    visible.forEach((c, i) => {
      const cx = Math.round(offset + i * step + step / 2);
      const rising = c.close >= c.open;
      const color = rising ? colors.up : colors.down;
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = color;
      const vh = ((c.volume || 0) / maxVolume) * volumeH;
      ctx.fillRect(cx - body / 2, plotH - vh, body, vh);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.beginPath(); ctx.moveTo(cx + 0.5, y(c.high)); ctx.lineTo(cx + 0.5, y(c.low)); ctx.stroke();
      const top = y(Math.max(c.open, c.close));
      const h = Math.max(1, y(Math.min(c.open, c.close)) - top);
      ctx.fillRect(cx - body / 2, top, body, h);
    });

    const last = visible[visible.length - 1];
    const ly = Math.round(y(last.close)) + 0.5;
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = colors.accent;
    ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(plotW, ly); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = colors.accent;
    ctx.fillRect(plotW + 2, ly - 9, AXIS_WIDTH - 4, 18);
    ctx.fillStyle = cssVar("--bg");
    ctx.fillText(formatPrice(last.close), plotW + 10, ly);

    if (this.hover) {
      const cx = Math.round(offset + this.hover.index * step + step / 2) + 0.5;
      ctx.strokeStyle = colors.text;
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, plotH); ctx.stroke();
      if (this.hover.y < priceH) {
        const hy = Math.round(this.hover.y) + 0.5;
        ctx.beginPath(); ctx.moveTo(0, hy); ctx.lineTo(plotW, hy); ctx.stroke();
        const price = low + (1 - (this.hover.y - 8) / (priceH - 8)) * (high - low);
        ctx.setLineDash([]);
        ctx.fillStyle = colors.surface;
        ctx.fillRect(plotW + 2, hy - 9, AXIS_WIDTH - 4, 18);
        ctx.fillStyle = colors.ivory;
        ctx.fillText(formatPrice(price), plotW + 10, hy);
      }
      ctx.setLineDash([]);
    }
  }
}
