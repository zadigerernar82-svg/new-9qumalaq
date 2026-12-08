import { useEffect, useState } from 'react';
import { validateName } from '../game/characters';
import {
  callGame,
  ensureSession,
  GameApiError,
  listPublicRooms,
  serverNow,
  supabaseConfigured,
  type PublicRoom,
  type RoomRow,
} from '../online/api';
import { seatOf, useOnlineGame, useRoom } from '../online/useOnlineGame';
import { useSettings } from '../state/settings';
import { readJSON, writeJSON } from '../state/storage';
import { Avatar, TopBar } from './common';
import { GameView } from './GameView';
import { CharacterPicker, NameInput } from './PlayerSetup';

const ERR: Record<string, { kk: string; ru: string; en: string }> = {
  room_not_found: { kk: 'Бөлме табылмады', ru: 'Комната не найдена', en: 'Room not found' },
  room_full: { kk: 'Бөлме толы (2 ойыншы)', ru: 'Комната заполнена (2 игрока)', en: 'Room is full (2 players)' },
  rate_limited: { kk: 'Тым көп әрекет. Бір минуттан соң көріңіз', ru: 'Слишком много попыток. Подождите минуту', en: 'Too many attempts. Wait a minute' },
  invalid_name: { kk: 'Есім жарамсыз', ru: 'Недопустимое имя', en: 'Invalid name' },
  stale_version: { kk: 'Күй жаңартылды, қайталаңыз', ru: 'Состояние обновилось, повторите', en: 'State changed, try again' },
  network: { kk: 'Желі қатесі', ru: 'Ошибка сети', en: 'Network error' },
};

export default function OnlineScreen({ initialCode, onExit }: { initialCode?: string; onExit: () => void }) {
  const { t, settings } = useSettings();
  const [uid, setUid] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const saved = readJSON<{ names: [string, string]; avatars: [string, string] }>('tq.lastPlayers', { names: ['', ''], avatars: ['arman', 'dana'] });
  const [name, setName] = useState(saved.names[0]);
  const [avatar, setAvatar] = useState(saved.avatars[0]);
  const [code, setCode] = useState((initialCode ?? '').toUpperCase());
  const [time, setTime] = useState<number | null>(10);
  const [roomId, setRoomId] = useState<string | null>(() => readJSON<string | null>('tq.onlineRoom', null));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isPublic, setIsPublic] = useState(() => readJSON<boolean>('tq.publicRoom', true));
  const [publicRooms, setPublicRooms] = useState<PublicRoom[] | null>(null);

  useEffect(() => {
    if (!supabaseConfigured) return;
    ensureSession()
      .then(setUid)
      .catch((e) => setAuthErr(String(e.message ?? e)));
  }, []);

  const { room, setRoom, connected, opponentOnline } = useRoom(roomId, uid);

  // Бұрынғы бөлмеге қайта кіргенде, бөлме жабылған/бөтен болса — тазалау
  useEffect(() => {
    if (room && uid && ((room.host_id !== uid && room.guest_id !== uid) || room.status === 'abandoned')) {
      setRoomId(null);
      writeJSON('tq.onlineRoom', null);
    }
  }, [room, uid]);

  // Лобби: ашық бөлмелер тізімі әр 4 секунд сайын жаңарады
  const inLobby = !!uid && !roomId;
  useEffect(() => {
    if (!inLobby) return;
    let alive = true;
    const load = () =>
      listPublicRooms()
        .then((r) => alive && setPublicRooms(r))
        .catch(() => alive && setPublicRooms((p) => p ?? []));
    void load();
    const id = window.setInterval(load, 4000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [inLobby]);

  // Ашық бөлменің иесі күтіп отырғанда серверге «осындамын» белгісін береді;
  // иесі бетті жапса, бөлме 90 секундтан кейін лоббиден жасырылады.
  const hosting = !!room && !!uid && room.host_id === uid && room.status === 'waiting' && !!room.is_public;
  const hostingRoomId = hosting ? room!.id : null;
  useEffect(() => {
    if (!hostingRoomId) return;
    const ping = () => void callGame({ action: 'ping', roomId: hostingRoomId }).catch(() => undefined);
    const id = window.setInterval(ping, 30000);
    return () => window.clearInterval(id);
  }, [hostingRoomId]);

  if (!supabaseConfigured) {
    return (
      <div className="screen text-screen">
        <TopBar title={t('online.title')} onBack={onExit} />
        <div className="card notice-card" data-testid="online-not-configured">
          <h2>⚙️ Supabase</h2>
          <p>{t('online.notConfigured')}</p>
          <pre className="code">VITE_SUPABASE_URL=…{'\n'}VITE_SUPABASE_ANON_KEY=…</pre>
        </div>
      </div>
    );
  }

  const errText = (e: unknown) => {
    const c = e instanceof GameApiError ? e.code : 'network';
    return (ERR[c] ?? ERR.network)[settings.lang];
  };

  const enter = (r: RoomRow) => {
    setRoom(r);
    setRoomId(r.id);
    writeJSON('tq.onlineRoom', r.id);
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  };

  const run = async (fn: () => Promise<RoomRow>) => {
    setTried(true);
    const n = validateName(name);
    if (!n) return;
    writeJSON('tq.lastPlayers', { names: [name, saved.names[1]], avatars: [avatar, saved.avatars[1]] });
    setBusy(true);
    setErr(null);
    try {
      enter(await fn());
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    if (room && room.status !== 'playing') await callGame({ action: 'leave', roomId: room.id }).catch(() => undefined);
    setRoomId(null);
    writeJSON('tq.onlineRoom', null);
    onExit();
  };

  if (authErr)
    return (
      <div className="screen text-screen">
        <TopBar title={t('online.title')} onBack={onExit} />
        <div className="card error">
          {t('online.error')}: {authErr}
        </div>
      </div>
    );
  if (!uid) return <div className="screen center">{t('online.connecting')}</div>;

  // ---- ойын жүріп жатыр
  if (room && room.state && (room.status === 'playing' || room.status === 'finished')) {
    return <OnlineGame room={room} uid={uid} accept={setRoom} connected={connected} opponentOnline={opponentOnline} onExit={leave} />;
  }

  // ---- күту бөлмесі
  if (room) {
    const isHost = room.host_id === uid;
    const link = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    const myReady = isHost ? room.host_ready : room.guest_ready;
    return (
      <div className="screen text-screen">
        <TopBar title={t('online.title')} onBack={leave} />
        <div className="card waiting">
          <span className={`room-kind ${room.is_public ? 'public' : 'private'}`} data-testid="room-kind">
            {room.is_public ? `🌍 ${t('online.publicRoom')}` : `🔒 ${t('online.privateRoom')}`}
          </span>
          <div className="room-code" data-testid="room-code">
            <small>{t('online.code')}</small>
            <b>{room.code}</b>
          </div>
          <div className="row gap wrap center">
            <input readOnly value={link} className="invite" aria-label={t('online.invite')} onFocus={(e) => e.target.select()} />
            <button
              className="btn"
              onClick={() => {
                void navigator.clipboard?.writeText(link);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? t('online.copied') : t('online.copy')}
            </button>
          </div>
          <div className="seats">
            {[
              { n: room.host_name, a: room.host_avatar, r: room.host_ready, me: isHost },
              room.guest_id ? { n: room.guest_name ?? '', a: room.guest_avatar ?? 'dana', r: room.guest_ready, me: !isHost } : null,
            ].map((s, i) =>
              s ? (
                <div key={i} className={`seat${s.r ? ' ready' : ''}`}>
                  <Avatar id={s.a} size={56} />
                  <b>
                    {s.n} {s.me && <small>({t('online.you')})</small>}
                  </b>
                  <span>{s.r ? `✓ ${t('online.isReady')}` : t('online.notReady')}</span>
                </div>
              ) : (
                <div key={i} className="seat empty">
                  <span className="spinner" />
                  <span>{t('online.waiting')}</span>
                </div>
              ),
            )}
          </div>
          <button
            className={`btn big ${myReady ? '' : 'primary'}`}
            onClick={() => void callGame({ action: 'ready', roomId: room.id, ready: !myReady }).then(setRoom).catch((e) => setErr(errText(e)))}
            data-testid="ready-btn"
          >
            {myReady ? `✓ ${t('online.isReady')}` : t('online.ready')}
          </button>
          {err && <p className="error">{err}</p>}
        </div>
      </div>
    );
  }

  // ---- лобби
  return (
    <div className="screen setup">
      <TopBar title={t('online.title')} onBack={onExit} />
      <div className="setup-grid">
        <section className="card">
          <NameInput value={name} onChange={setName} label={t('setup.name')} testId="online-name" showError={tried} />
          <h3>{t('setup.character')}</h3>
          <CharacterPicker idPrefix="on" value={avatar} onChange={setAvatar} />
        </section>
        <section className="card">
          <h2>{t('online.create')}</h2>
          <div className="seg">
            {[null, 5, 10, 15].map((m) => (
              <button key={String(m)} className={`chip${time === m ? ' on' : ''}`} onClick={() => setTime(m)}>
                {m ? `${m} ${t('setup.min')}` : t('setup.unlimited')}
              </button>
            ))}
          </div>
          <label className="set-row toggle public-toggle">
            <span>
              🌍 {t('online.publicRoom')}
              <small className="muted"> — {t('online.publicHint')}</small>
            </span>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => {
                setIsPublic(e.target.checked);
                writeJSON('tq.publicRoom', e.target.checked);
              }}
              data-testid="public-toggle"
            />
          </label>
          <button
            className="btn primary big"
            disabled={busy}
            onClick={() =>
              void run(() =>
                callGame({ action: 'create', name: validateName(name)!, avatar, timeMs: time ? time * 60000 : null, isPublic }),
              )
            }
            data-testid="create-room"
          >
            ＋ {t('online.create')}
          </button>
          <h2>{t('online.join')}</h2>
          <div className="row gap">
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="ABC123"
              aria-label={t('online.code')}
              inputMode="text"
              autoCapitalize="characters"
              data-testid="join-code"
            />
            <button
              className="btn"
              disabled={busy || code.length !== 6}
              onClick={() => void run(() => callGame({ action: 'join', code, name: validateName(name)!, avatar }))}
              data-testid="join-room"
            >
              {t('online.join')}
            </button>
          </div>
          {err && <p className="error">{err}</p>}
        </section>
        <section className="card lobby-card">
          <h2>
            🌍 {t('online.openRooms')} {publicRooms && publicRooms.length > 0 && <span className="count-badge">{publicRooms.length}</span>}
          </h2>
          {publicRooms === null && <p className="muted">{t('online.connecting')}</p>}
          {publicRooms?.length === 0 && <p className="muted" data-testid="no-open-rooms">{t('online.noOpenRooms')}</p>}
          <ul className="open-rooms" data-testid="open-rooms">
            {publicRooms?.map((r) => {
              const mins = Math.max(0, Math.round((serverNow() - new Date(r.createdAt).getTime()) / 60000));
              return (
                <li key={r.code}>
                  <Avatar id={r.hostAvatar} size={40} />
                  <div className="or-info">
                    <b>{r.hostName}</b>
                    <small className="muted">
                      ⏱ {r.timeMs ? `${r.timeMs / 60000} ${t('setup.min')}` : t('setup.unlimited')} · {mins} {t('setup.min')}
                    </small>
                  </div>
                  {r.mine ? (
                    <span className="muted small">{t('online.you')}</span>
                  ) : (
                    <button
                      className="btn primary small"
                      disabled={busy}
                      onClick={() => void run(() => callGame({ action: 'join', code: r.code, name: validateName(name)!, avatar }))}
                      data-testid={`join-open-${r.code}`}
                    >
                      {t('online.joinOpen')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

function OnlineGame({
  room,
  uid,
  accept,
  connected,
  opponentOnline,
  onExit,
}: {
  room: RoomRow;
  uid: string;
  accept: (r: RoomRow) => void;
  connected: boolean;
  opponentOnline: boolean;
  onExit: () => void;
}) {
  const c = useOnlineGame(room, uid, accept, connected, opponentOnline);
  return <GameView c={c} onExit={onExit} bottomSeat={seatOf(room, uid) ?? 0} />;
}
