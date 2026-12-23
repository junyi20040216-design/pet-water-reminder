import { useMemo } from 'react';
import type { SyntheticEvent } from 'react';
import { useAppStore } from '../store/useAppStore';
import PikaSprite from './PikaSprite';
import { IDLE_SEQUENCE, type SpriteRowId } from './sprites';
import { ALERT_ACTIONS } from './alertActions';
import { PET_CONFIG } from './pet.config';
import type { AlertAction } from '../domain/types';
import './pet.css';
import './effects.css';

// 状态 → 精灵动作序列（待机轮换；提醒时使用动作池选中的动作）
function pickRows(state: string, action: AlertAction | null): SpriteRowId[] {
  if (state === 'alert' && action) return [ALERT_ACTIONS[action].row];
  switch (state) {
    case 'happy':
      return ['waving'];
    case 'sleep':
      return ['waiting'];
    case 'achieved':
      return ['jumping'];
    default:
      return IDLE_SEQUENCE;
  }
}

const stop = (e: SyntheticEvent) => e.stopPropagation();

export default function PetStage() {
  const petState = useAppStore((s) => s.petState);
  const alert = useAppStore((s) => s.alert);
  const today = useAppStore((s) => s.today);
  const config = useAppStore((s) => s.config);
  const lastRecord = useAppStore((s) => s.lastRecord);
  const undoCount = useAppStore((s) => s.undoStack.length);
  const recordDrink = useAppStore((s) => s.recordDrink);
  const undoLastRecord = useAppStore((s) => s.undoLastRecord);

  const drunk = today.records.reduce((sum, r) => sum + r.amountMl, 0);
  const goal = config.goalEnabled ? config.dailyGoalMl : 0;
  const pct = goal > 0 ? Math.min(1, drunk / goal) : 0;

  const fx = petState === 'alert' && alert ? ALERT_ACTIONS[alert.action].fx : '';

  const bubble = useMemo(() => {
    if (petState === 'alert' && alert) {
      if (alert.missed) return '刚才错过了一次，现在补上～';
      const lines = PET_CONFIG.lines.reminder;
      return lines[alert.startedAt % lines.length];
    }
    if (petState === 'achieved') {
      const base = PET_CONFIG.lines.achieved[0];
      return lastRecord ? `${base} +${lastRecord.amountMl}ml` : base;
    }
    if (petState === 'happy' && lastRecord) return `+${lastRecord.amountMl}ml`;
    return null;
  }, [petState, alert, lastRecord]);

  return (
    <div className={`pet-stage${fx ? ` ${fx}` : ''}`}>
      {bubble && <div className="pet-bubble">{bubble}</div>}
      <PikaSprite className="pet-sprite" rows={pickRows(petState, alert?.action ?? null)} />
      <div className="pet-progress">
        <div
          className={`pet-progress-fill${pct >= 1 ? ' full' : ''}`}
          style={{ width: `${Math.round(pct * 100)}%` }}
        />
      </div>
      <div className="pet-progress-label">
        {goal > 0 ? `${drunk}/${goal} ml` : `${drunk} ml`}
      </div>

      {petState === 'alert' && (
        <button
          type="button"
          className="pet-drunk-btn"
          onMouseDown={stop}
          onMouseUp={(e) => {
            e.stopPropagation();
            recordDrink('reminder');
          }}
        >
          喝了 +{config.cupMl}ml
        </button>
      )}

      {lastRecord && petState !== 'alert' && (
        <button
          type="button"
          className="pet-undo-btn"
          onMouseDown={stop}
          onMouseUp={(e) => {
            e.stopPropagation();
            undoLastRecord();
          }}
        >
          撤销{undoCount > 1 ? ` ×${undoCount}` : ''}
        </button>
      )}
    </div>
  );
}
