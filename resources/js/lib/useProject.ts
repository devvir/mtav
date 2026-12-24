import type { SharedProps } from '@/types/page';
import { usePage } from '@inertiajs/react';

/** The project a page is framed in */
export type FramedProject = NonNullable<SharedProps['project']>;

/**
 * The project the page belongs to: every page under ProjectLayout (and the details shown on
 * them) has one. Anywhere else it is a mistake, said at once.
 */
export function useProject(): FramedProject {
  const { project } = usePage<SharedProps>().props;
  if (!project) throw new Error('useProject() is for pages framed in a project');
  return project;
}
