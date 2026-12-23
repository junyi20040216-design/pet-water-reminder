// 皮卡丘音效（素材仅个人本地使用）
import { PET_CONFIG } from './pet.config';

const CLICK_SOUND = '/assets/pikapika.mp3'; // 皮卡皮卡

let cryAudio: HTMLAudioElement | null = null;

function getCryAudio(): HTMLAudioElement {
  if (!cryAudio) {
    cryAudio = new Audio(CLICK_SOUND);
    cryAudio.volume = 0.8;
  }
  return cryAudio;
}

// 播放叫声（点击宠物 / 提醒时都用同一份素材）
export function playCry(volume = 0.8): void {
  const a = getCryAudio();
  a.volume = volume;
  a.currentTime = 0;
  void a.play().catch(() => {
    // 自动播放策略拒绝时静默忽略
  });
}

// —— 提醒声音：叫声 + 语音「皮卡皮卡，主人快去喝水！」，一次提醒共播 3 次（约第 0/20/40 秒）——
const ALERT_SOUND_DELAYS = [0, 20000, 40000];
let alertTimers: number[] = [];

function speak(text: string): void {
  if (typeof speechSynthesis === 'undefined') return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch {
    // 系统无可用中文语音时静默跳过
  }
}

export function startAlertSound(soundEnabled: boolean, voiceEnabled: boolean): void {
  stopAlertSound();
  for (const delay of ALERT_SOUND_DELAYS) {
    if (soundEnabled) {
      alertTimers.push(window.setTimeout(() => playCry(0.9), delay));
    }
    if (voiceEnabled) {
      alertTimers.push(window.setTimeout(() => speak(PET_CONFIG.lines.voice), delay + 800));
    }
  }
}

export function stopAlertSound(): void {
  for (const id of alertTimers) window.clearTimeout(id);
  alertTimers = [];
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  if (cryAudio) {
    cryAudio.pause();
    cryAudio.currentTime = 0;
  }
}
