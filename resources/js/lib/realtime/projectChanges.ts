import { usePage } from '@inertiajs/react';
import { useEffect, useEffectEvent } from 'react';
import { followProps } from './catchUp';
import { listenOn, realtimeEnabled } from './connection';
import { reloadSoon } from './spread';

export interface ProjectChange {
  resource: string;
  action: 'created' | 'updated' | 'deleted';
  id: number;
  by: number | null;
}

/**
 * Keep the page in sync with its project: when one of the given resources changes (on
 * another page: someone else's, or this person's other tab or device), reload the page
 * props listed for it, a random moment later (everyone online hears it at once), changes
 * within that moment in one reload. The page that made the change is never told (the server
 * leaves out its connection).
 *
 *   useProjectChanges({ families: ['families'], people: ['families'] })
 */
export function useProjectChanges(reloads: Record<string, string[]>) {
  const { props } = usePage();
  const projectId = props.project?.id;
  const onChange = useEffectEvent((change: ProjectChange) => {
    const only = reloads[change.resource];
    if (only) reloadSoon(only);
  });
  const followed = [...new Set(Object.values(reloads).flat())].sort().join(',');

  useEffect(() => {
    if (!projectId || !realtimeEnabled()) return undefined;

    const stopListening = listenOn(`projects.${projectId}`, { '.changed': onChange });
    const stopFollowing = followProps(followed ? followed.split(',') : []);
    return () => {
      stopListening();
      stopFollowing();
    };
  }, [projectId, followed]);
}
