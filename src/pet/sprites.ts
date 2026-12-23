// 高清皮卡丘精灵图元数据
// 素材来源：hanyu77/codex-pikachu-hd-pet（粉丝自制、仅个人非商用）；公开发布前需整体替换
export const ATLAS_URL = '/assets/pikachu-atlas.webp';
export const CELL_W = 192;
export const CELL_H = 208;

export type SpriteRowId =
  | 'idle'
  | 'runRight'
  | 'runLeft'
  | 'waving'
  | 'jumping'
  | 'failed'
  | 'waiting'
  | 'running'
  | 'review';

export interface SpriteRow {
  row: number; // 在精灵图中的行号
  frames: number; // 该行动画帧数
  fps: number; // 播放帧率
  loops: number; // 在动作序列中循环几轮后切下一个动作
}

export const SPRITE_ROWS: Record<SpriteRowId, SpriteRow> = {
  idle: { row: 0, frames: 6, fps: 6, loops: 8 }, // 待机：眨眼扇耳（约 8 秒）
  runRight: { row: 1, frames: 8, fps: 8, loops: 4 }, // 抱球向右跑（约 4 秒）
  runLeft: { row: 2, frames: 8, fps: 8, loops: 4 }, // 抱球向左跑（约 4 秒）
  waving: { row: 3, frames: 4, fps: 6, loops: 8 }, // 挥手（约 5.3 秒）
  jumping: { row: 4, frames: 5, fps: 8, loops: 7 }, // 蹦跳（约 4.4 秒）
  failed: { row: 5, frames: 8, fps: 8, loops: 1 }, // 哭丧脸
  waiting: { row: 6, frames: 6, fps: 6, loops: 6 }, // 站着等待（约 6 秒）
  running: { row: 7, frames: 6, fps: 8, loops: 6 }, // 原地跑动（约 4.5 秒）
  review: { row: 8, frames: 6, fps: 2, loops: 2 }, // 张望（来回转头，放慢：约 3 秒一轮，共 6 秒）
};

// 待机轮换序列：以 idle 为主，穿插挥手/张望/蹦跳/等待/跑动，避免长时间只有一个动作
export const IDLE_SEQUENCE: SpriteRowId[] = [
  'idle',
  'waving',
  'idle',
  'review',
  'idle',
  'jumping',
  'idle',
  'waiting',
  'idle',
  'running',
  'runRight',
  'runLeft',
];
