import { lazy, Suspense } from 'react';
import type { Screen } from '../App';
import { useSettings } from '../state/settings';
import { use3D } from './BoardStage';
import { ErrorBoundary, Logo } from './common';

const MenuScene = lazy(() => import('../scene/MenuScene'));

export function MainMenu({ go }: { go: (s: Screen) => void }) {
  const { t, settings, update } = useSettings();
  const is3D = use3D();
  const items: { key: Parameters<typeof t>[0]; icon: string; to: Screen; primary?: boolean; id: string }[] = [
    { key: 'menu.local', icon: '👥', to: { name: 'setup', mode: 'local' }, primary: true, id: 'local' },
    { key: 'menu.online', icon: '🌐', to: { name: 'online' }, id: 'online' },
    { key: 'menu.bot', icon: '🤖', to: { name: 'setup', mode: 'bot' }, id: 'bot' },
    { key: 'menu.learn', icon: '🎓', to: { name: 'learn' }, id: 'learn' },
    { key: 'menu.rules', icon: '📜', to: { name: 'rules' }, id: 'rules' },
    { key: 'menu.settings', icon: '⚙️', to: { name: 'settings' }, id: 'settings' },
  ];
  return (
    <div className="menu">
      <div className="menu-bg" aria-hidden="true">
        {is3D ? (
          <ErrorBoundary fallback={<div className="menu-bg-2d" />}>
            <Suspense fallback={<div className="menu-bg-2d" />}>
              <MenuScene quality={settings.graphics === '2d' ? 'low' : settings.graphics} />
            </Suspense>
          </ErrorBoundary>
        ) : (
          <div className="menu-bg-2d" />
        )}
      </div>
      <div className="menu-panel">
        <Logo />
        <p className="menu-sub">{t('app.subtitle')}</p>
        <nav className="menu-buttons">
          {items.map((it) => (
            <button key={it.id} className={`menu-btn${it.primary ? ' primary' : ''}`} onClick={() => go(it.to)} data-testid={`menu-${it.id}`}>
              <span className="mi">{it.icon}</span>
              {t(it.key)}
            </button>
          ))}
        </nav>
        <div className="menu-footer">
          <button className="link" onClick={() => go({ name: 'stats' })} data-testid="menu-stats">
            📊 {t('menu.stats')}
          </button>
          <div className="lang-switch" role="group" aria-label={t('settings.language')}>
            {(['kk', 'ru', 'en'] as const).map((l) => (
              <button key={l} className={`chip${settings.lang === l ? ' on' : ''}`} onClick={() => update({ lang: l })}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
