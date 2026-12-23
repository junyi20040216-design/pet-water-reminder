import { useMemo } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { loadDay } from '../../domain/storage';
import { totalDrunk } from '../../domain/drink';
import { todayKey } from '../../domain/types';
import type { DrinkRecord } from '../../domain/types';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const SOURCE_LABEL: Record<DrinkRecord['source'], string> = {
  pet: '点皮卡丘',
  reminder: '提醒记录',
  tray: '托盘记录',
  settings: '设置记录',
};

function fmtHM(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function keyDaysAgo(base: Date, offset: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() - offset);
  return todayKey(d);
}

interface DayStat {
  dayKey: string;
  label: string;
  drunk: number;
  reached: boolean;
  isToday: boolean;
}

// 近 7 天柱状图 + 连续达标 + 今日明细（可删除误记）
export default function HistoryPanel({ now }: { now: number }) {
  const today = useAppStore((s) => s.today);
  const config = useAppStore((s) => s.config);
  const deleteRecord = useAppStore((s) => s.deleteRecord);

  // 近 7 天统计（随 now 每秒轻量重算，保证跨窗口记录实时可见）
  const stats = useMemo<DayStat[]>(() => {
    const base = new Date(now);
    const list: DayStat[] = [];
    for (let i = 6; i >= 0; i--) {
      const key = keyDaysAgo(base, i);
      const bucket = key === today.dayKey ? today : loadDay(key, config.dailyGoalMl);
      const drunk = totalDrunk(bucket);
      const goal = config.goalEnabled ? bucket.goalMl || config.dailyGoalMl : 0;
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      list.push({
        dayKey: key,
        label: i === 0 ? '今天' : `周${WEEKDAYS[d.getDay()]}`,
        drunk,
        reached: goal > 0 && drunk >= goal,
        isToday: i === 0,
      });
    }
    return list;
  }, [now, today, config.dailyGoalMl, config.goalEnabled]);

  // 连续达标天数：从今天往回数；今天未达标不打断
  const streak = useMemo(() => {
    let n = 0;
    const base = new Date();
    for (let i = 0; i < 366; i++) {
      const key = keyDaysAgo(base, i);
      const bucket = key === today.dayKey ? today : loadDay(key, config.dailyGoalMl);
      const goal = bucket.goalMl || config.dailyGoalMl;
      const reached = config.goalEnabled && goal > 0 && totalDrunk(bucket) >= goal;
      if (reached) {
        n += 1;
      } else if (i > 0) {
        break;
      }
    }
    return n;
  }, [today, config.dailyGoalMl, config.goalEnabled]);

  const scaleMax = Math.max(
    1,
    ...stats.map((s) => s.drunk),
    config.goalEnabled ? config.dailyGoalMl : 0,
  );
  const baseY = 116;
  const chartH = 100;
  const goalY = config.goalEnabled ? baseY - (config.dailyGoalMl / scaleMax) * chartH : null;

  const records = [...today.records].sort((a, b) => b.at - a.at);

  return (
    <div>
      <p className="streak">连续达标：{streak} 天</p>
      <svg className="hist-chart" viewBox="0 0 420 150" role="img" aria-label="近 7 天喝水统计">
        {goalY != null && (
          <>
            <line x1="0" x2="420" y1={goalY} y2={goalY} stroke="#c9d6ea" strokeDasharray="4 4" />
            <text x="418" y={goalY - 4} textAnchor="end" className="hist-goal-label">
              目标 {config.dailyGoalMl}ml
            </text>
          </>
        )}
        {stats.map((s, i) => {
          const x = 14 + i * 58;
          const h =
            s.drunk > 0
              ? Math.max(3, Math.round((Math.min(s.drunk, scaleMax) / scaleMax) * chartH))
              : 0;
          const y = baseY - h;
          return (
            <g key={s.dayKey}>
              {h > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={34}
                  height={h}
                  rx={5}
                  className={`hist-bar${s.reached ? ' reached' : ''}${s.isToday ? ' today' : ''}`}
                />
              )}
              {s.drunk > 0 && (
                <text x={x + 17} y={y - 4} textAnchor="middle" className="hist-val">
                  {s.drunk}
                </text>
              )}
              <text
                x={x + 17}
                y={134}
                textAnchor="middle"
                className={`hist-day${s.isToday ? ' today' : ''}`}
              >
                {s.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="detail-list">
        {records.length === 0 && <p className="muted">今天还没有记录，点一下皮卡丘记一杯吧。</p>}
        {records.map((r) => (
          <div key={r.id} className="detail-row">
            <span className="detail-time">{fmtHM(r.at)}</span>
            <span className="detail-amount">+{r.amountMl} ml</span>
            <span className="detail-src">{SOURCE_LABEL[r.source] ?? r.source}</span>
            <button type="button" className="detail-del" onClick={() => deleteRecord(r.id)}>
              删除
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
