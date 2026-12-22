import { type ComponentType, useCallback, useEffect, useState } from 'react';

type ChunkModule<P> = { default: ComponentType<P> };

export type ChunkRecoveryStatus =
  /** the file did not arrive: show the card */
  | 'failed'
  /** the player pressed 다시 시도 */
  | 'retrying'
  /** closed and opened again: that is a retry of its own, so show the placeholder */
  | 'opening';

export interface ChunkRecoveryProps<P> {
  status: ChunkRecoveryStatus;
  onRetry: () => void;
  /** what the screen itself was given (onClose and so on) */
  target: P;
}

/**
 * v12.91 a lazy screen whose file fails to load no longer takes the whole game down to the error screen.
 *
 * `React.lazy` remembers a rejected import for good, so the failure is turned into a component instead: it
 * shows `Recovery` in that one place, asks for the file again on request, and becomes the real screen once
 * the file arrives.
 */
export function recoverChunk<P extends object>(
  load: () => Promise<ChunkModule<P>>,
  Recovery: ComponentType<ChunkRecoveryProps<P>>,
): Promise<ChunkModule<P>> {
  return load().catch((err: unknown) => {
    console.warn('[RoadToTreble] a screen file did not load', err);
    return { default: withRecovery(load, Recovery) };
  });
}

function withRecovery<P extends object>(
  load: () => Promise<ChunkModule<P>>,
  Recovery: ComponentType<ChunkRecoveryProps<P>>,
): ComponentType<P> {
  let Loaded: ComponentType<P> | null = null;
  let openedBefore = false;

  return function ChunkRecovery(props: P) {
    const [first] = useState<ChunkRecoveryStatus>(() => (openedBefore ? 'opening' : 'failed'));
    const [status, setStatus] = useState<ChunkRecoveryStatus | 'ready'>(Loaded ? 'ready' : first);

    const attempt = useCallback(() => {
      void load().then(
        (m) => {
          Loaded = m.default;
          setStatus('ready');
        },
        () => setStatus('failed'),
      );
    }, []);

    useEffect(() => {
      if (first === 'opening' && !Loaded) attempt();
      return () => {
        openedBefore = true;
      };
    }, [attempt, first]);

    if (status === 'ready' && Loaded) {
      const Screen = Loaded;
      return <Screen {...props} />;
    }
    return (
      <Recovery
        status={status === 'ready' ? 'failed' : status}
        onRetry={() => {
          setStatus('retrying');
          attempt();
        }}
        target={props}
      />
    );
  };
}
