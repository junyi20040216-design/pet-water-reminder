import { useEffect, useRef } from 'react';
import { ATLAS_URL, CELL_H, CELL_W, SPRITE_ROWS, type SpriteRowId } from './sprites';

// canvas 内部按 2 倍绘制，CSS 缩放显示时保持清晰（素材源 192x208）
const SCALE = 2;

let atlasImage: HTMLImageElement | null = null;

function getAtlas(): HTMLImageElement {
  if (!atlasImage) {
    atlasImage = new Image();
    atlasImage.src = ATLAS_URL;
  }
  return atlasImage;
}

interface PikaSpriteProps {
  rows: SpriteRowId[];
  className?: string;
}

// 精灵图帧动画播放器：按动作序列轮换，每个动作循环 loops 轮后切下一个
export default function PikaSprite({ rows, className }: PikaSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rowsKey = rows.join(',');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const seq = rowsKey.split(',') as SpriteRowId[];
    const img = getAtlas();

    let raf = 0;
    let seqIndex = 0;
    let frame = 0;
    let loops = 0;
    let last = 0;
    let alive = true;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const current = () => SPRITE_ROWS[seq[seqIndex]];

    const draw = () => {
      const r = current();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        img,
        frame * CELL_W,
        r.row * CELL_H,
        CELL_W,
        CELL_H,
        0,
        0,
        CELL_W * SCALE,
        CELL_H * SCALE,
      );
    };

    const tick = (now: number) => {
      if (!alive) return;
      const r = current();
      if (now - last >= 1000 / r.fps) {
        last = now;
        frame += 1;
        if (frame >= r.frames) {
          frame = 0;
          loops += 1;
          if (loops >= r.loops) {
            loops = 0;
            seqIndex = (seqIndex + 1) % seq.length;
          }
        }
        draw();
      }
      raf = requestAnimationFrame(tick);
    };

    const start = () => {
      if (!alive) return;
      draw();
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };

    if (img.complete && img.naturalWidth > 0) {
      start();
    } else {
      img.addEventListener('load', start, { once: true });
    }

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      img.removeEventListener('load', start);
    };
  }, [rowsKey]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      width={CELL_W * SCALE}
      height={CELL_H * SCALE}
      aria-label="皮卡丘"
    />
  );
}
