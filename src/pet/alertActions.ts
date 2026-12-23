// 提醒动作池：每个动作 = 精灵行动画 + CSS 特效层（effects.css）+ 中文名
import type { AlertAction } from '../domain/types';
import type { SpriteRowId } from './sprites';

export interface AlertActionDef {
  label: string;
  row: SpriteRowId;
  fx: string; // CSS 特效类名
}

export const ALERT_ACTIONS: Record<AlertAction, AlertActionDef> = {
  discharge: { label: '放电', row: 'jumping', fx: 'fx-discharge' },
  cry: { label: '哭闹', row: 'failed', fx: 'fx-cry' },
  stomp: { label: '跺脚生气', row: 'jumping', fx: 'fx-stomp' },
  spin: { label: '转圈催促', row: 'running', fx: 'fx-spin' },
  roll: { label: '打滚耍赖', row: 'running', fx: 'fx-roll' },
  cup: { label: '举杯示意', row: 'waving', fx: 'fx-cup' },
  idea: { label: '灵机一动', row: 'review', fx: 'fx-idea' },
  dance: { label: '蹦跶催促', row: 'jumping', fx: 'fx-dance' },
};

export const ALERT_ACTION_LIST = Object.keys(ALERT_ACTIONS) as AlertAction[];
