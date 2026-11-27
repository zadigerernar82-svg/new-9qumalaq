import { lazy, Suspense, useState } from 'react';
import type { Player } from '../engine/rules';
import type { BoardView } from '../game/types';
import type { CameraMode } from '../scene/layout';
import { useSettings } from '../state/settings';
import { Board2D } from './Board2D';
import { ErrorBoundary, hasWebGL } from './common';

const Scene3D = lazy(() => import('../scene/Scene3D'));

interface Props {
  view: BoardView;
  onPitClick: (index: number) => void;
  bottomSeat?: Player;
  intro: boolean;
  onIntroDone: () => void;
  cameraMode: CameraMode;
  setCameraMode: (m: CameraMode) => void;
  resetTick: number;
  flipTop: boolean;
}

const webgl = typeof document !== 'undefined' ? hasWebGL() : false;

export function use3D() {
  const { settings } = useSettings();
  return settings.graphics !== '2d' && webgl;
}

/** 3D сахна немесе 2D fallback. 3D сәтсіз болса автоматты түрде 2D-ге ауысады. */
export function BoardStage(props: Props) {
  const { settings, t, update } = useSettings();
  const [failed, setFailed] = useState(false);
  const want3D = settings.graphics !== '2d' && webgl && !failed;
  const board2d = (
    <div className="stage-2d">
      {(failed || (!webgl && settings.graphics !== '2d')) && <div className="notice">{t('webglFail')}</div>}
      <Board2D view={props.view} onPitClick={props.onPitClick} bottomSeat={props.bottomSeat} />
    </div>
  );
  if (!want3D) return board2d;
  return (
    <ErrorBoundary
      fallback={board2d}
      onError={() => {
        setFailed(true);
        update({ graphics: '2d' });
      }}
    >
      <Suspense fallback={<div className="stage-loading">TOĞYZQUMALAQ 3D…</div>}>
        <div className="stage-3d" data-camera-mode={props.intro ? 'intro' : props.cameraMode}>
          <Scene3D
            view={props.view}
            cameraMode={props.cameraMode}
            setCameraMode={props.setCameraMode}
            intro={props.intro}
            onIntroDone={props.onIntroDone}
            resetTick={props.resetTick}
            onPitClick={props.onPitClick}
            quality={settings.graphics === '2d' ? 'low' : settings.graphics}
            reduced={settings.reducedMotion}
            speed={settings.animSpeed}
            flipTop={props.flipTop}
            t={(k) => t(k)}
          />
        </div>
      </Suspense>
    </ErrorBoundary>
  );
}
