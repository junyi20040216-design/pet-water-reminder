import { useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { clearAll, exportAll, importAll } from '../../domain/storage';
import { saveBackupFile } from '../../platform/backup';
import { todayKey } from '../../domain/types';

// 数据备份：导出 / 导入 / 清空
export default function DataPanel() {
  const reloadAll = useAppStore((s) => s.reloadAll);
  const [msg, setMsg] = useState('');

  const onExport = async () => {
    const json = exportAll();
    const res = await saveBackupFile(json, `皮卡丘喝水备份-${todayKey()}.json`);
    setMsg(res.ok ? `已导出：${res.path ?? ''}` : `导出失败：${res.error ?? '未知错误'}`);
  };

  const onImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const res = importAll(text);
      if (res.ok) {
        reloadAll();
        setMsg('导入成功（导入前的数据已自动备份）');
      } else {
        setMsg(`导入失败：${res.error ?? '未知错误'}`);
      }
    } catch {
      setMsg('导入失败：无法读取文件');
    }
  };

  const onClear = () => {
    if (!window.confirm('确定清空全部数据吗？目标、设置和所有记录都会恢复默认。')) return;
    clearAll();
    reloadAll();
    setMsg('已清空全部数据');
  };

  return (
    <div>
      <div className="btn-row">
        <button type="button" className="btn primary" onClick={() => void onExport()}>
          导出 JSON
        </button>
        <label className="btn">
          导入 JSON
          <input
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void onImportFile(f);
            }}
          />
        </label>
        <button type="button" className="btn" onClick={onClear}>
          清空全部
        </button>
      </div>
      {msg && (
        <p className="muted" style={{ marginTop: 8, wordBreak: 'break-all' }}>
          {msg}
        </p>
      )}
    </div>
  );
}
