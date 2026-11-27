import { useState } from 'react';
import type { BotLevel } from '../bot/search';
import { BOT_NAMES, CHARACTERS, validateName } from '../game/characters';
import type { LocalGameConfig } from '../game/useLocalGame';
import { useSettings } from '../state/settings';
import { readJSON, writeJSON } from '../state/storage';
import { Avatar, TopBar } from './common';

export function CharacterPicker({ value, onChange, taken, idPrefix }: { value: string; onChange: (id: string) => void; taken?: string; idPrefix: string }) {
  const { settings, t } = useSettings();
  return (
    <div className="char-grid" role="radiogroup" aria-label={t('setup.character')}>
      {CHARACTERS.map((c) => (
        <button
          key={c.id}
          role="radio"
          aria-checked={value === c.id}
          className={`char-option${value === c.id ? ' on' : ''}${taken === c.id ? ' taken' : ''}`}
          onClick={() => onChange(c.id)}
          data-testid={`${idPrefix}-char-${c.id}`}
        >
          <Avatar id={c.id} size={56} />
          <span>{c.label[settings.lang]}</span>
        </button>
      ))}
    </div>
  );
}

export function NameInput({ value, onChange, label, testId, showError }: { value: string; onChange: (v: string) => void; label: string; testId: string; showError: boolean }) {
  const { t } = useSettings();
  const bad = showError && !validateName(value);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={32}
        placeholder={t('setup.namePh')}
        autoComplete="nickname"
        aria-invalid={bad}
        data-testid={testId}
      />
      {bad && <small className="error">{t('setup.nameErr')}</small>}
    </label>
  );
}

interface Props {
  mode: 'local' | 'bot';
  coach?: boolean;
  onBack: () => void;
  onStart: (c: LocalGameConfig) => void;
}

export function PlayerSetup({ mode, coach, onBack, onStart }: Props) {
  const { t } = useSettings();
  const saved = readJSON<{ names: [string, string]; avatars: [string, string] }>('tq.lastPlayers', {
    names: ['', ''],
    avatars: ['arman', 'dana'],
  });
  const [names, setNames] = useState<[string, string]>(saved.names);
  const [avatars, setAvatars] = useState<[string, string]>(saved.avatars);
  const [level, setLevel] = useState<BotLevel>(coach ? 'easy' : 'medium');
  const [time, setTime] = useState<number | null>(null);
  const [tried, setTried] = useState(false);

  const n0 = validateName(names[0]);
  const n1 = mode === 'local' ? validateName(names[1]) : 'bot';
  const ok = !!n0 && !!n1;

  const start = () => {
    setTried(true);
    if (!ok) return;
    writeJSON('tq.lastPlayers', { names, avatars });
    const bot = BOT_NAMES[level];
    onStart({
      mode,
      players:
        mode === 'local'
          ? [
              { name: n0!, avatar: avatars[0] },
              { name: n1!, avatar: avatars[1] },
            ]
          : [
              { name: n0!, avatar: avatars[0] },
              { name: `${bot.name} (${t(`setup.${level}` as const)})`, avatar: bot.avatar, isBot: true },
            ],
      botLevel: mode === 'bot' ? level : undefined,
      humanSeat: 0,
      timeMs: time ? time * 60000 : null,
      coach,
    });
  };

  return (
    <div className="screen setup">
      <TopBar title={mode === 'local' ? t('menu.local') : t('menu.bot')} onBack={onBack} />
      <div className="setup-grid">
        {[0, 1].slice(0, mode === 'local' ? 2 : 1).map((i) => (
          <section key={i} className="card">
            <h2>
              {t('setup.player')} {i + 1}
            </h2>
            <NameInput
              value={names[i]}
              onChange={(v) => setNames((n) => (i === 0 ? [v, n[1]] : [n[0], v]))}
              label={t('setup.name')}
              testId={`name-${i}`}
              showError={tried}
            />
            <h3>{t('setup.character')}</h3>
            <CharacterPicker
              idPrefix={`p${i}`}
              value={avatars[i]}
              taken={mode === 'local' ? avatars[1 - i] : undefined}
              onChange={(id) => setAvatars((a) => (i === 0 ? [id, a[1]] : [a[0], id]))}
            />
          </section>
        ))}
        <section className="card">
          {mode === 'bot' && (
            <>
              <h2>{t('setup.difficulty')}</h2>
              <div className="seg" role="radiogroup">
                {(['easy', 'medium', 'hard'] as const).map((l) => (
                  <button key={l} role="radio" aria-checked={level === l} className={`chip big${level === l ? ' on' : ''}`} onClick={() => setLevel(l)} data-testid={`level-${l}`}>
                    {t(`setup.${l}` as const)}
                  </button>
                ))}
              </div>
              <div className="bot-preview">
                <Avatar id={BOT_NAMES[level].avatar} size={48} />
                <span>{BOT_NAMES[level].name}</span>
              </div>
            </>
          )}
          <h2>{t('setup.time')}</h2>
          <div className="seg" role="radiogroup">
            {[null, 5, 10, 15].map((m) => (
              <button key={String(m)} role="radio" aria-checked={time === m} className={`chip big${time === m ? ' on' : ''}`} onClick={() => setTime(m)}>
                {m ? `${m} ${t('setup.min')}` : t('setup.unlimited')}
              </button>
            ))}
          </div>
          <button className="btn primary big start" onClick={start} aria-disabled={!ok} data-testid="start-game">
            ▶ {t('common.start')}
          </button>
          {tried && !ok && <p className="error">{t('setup.nameErr')}</p>}
        </section>
      </div>
    </div>
  );
}
