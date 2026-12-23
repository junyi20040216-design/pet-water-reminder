import React from 'react';
import ReactDOM from 'react-dom/client';
import PetApp from './pet/PetApp';
import SettingsApp from './features/settings/SettingsApp';
import './styles/tokens.css';
import './styles/global.css';

// 双窗口入口：?window=pet（宠物窗，透明）/ ?window=settings（设置窗）
const params = new URLSearchParams(window.location.search);
const isSettings = params.get('window') === 'settings';
document.body.dataset.window = isSettings ? 'settings' : 'pet';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isSettings ? <SettingsApp /> : <PetApp />}</React.StrictMode>,
);
