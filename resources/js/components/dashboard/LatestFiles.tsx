import { MediaGrid } from '@/components/domain/MediaGrid';
import { FoldablePanel } from '@/components/layout/FoldablePanel';
import { route } from '@/lib/route';
import { _ } from '@/lib/translations';
import { useProject } from '@/lib/useProject';
import type { Media } from '@/types/models';
import { Deferred, Link } from '@inertiajs/react';
import { Button, Skeleton } from '@mantine/core';
import { IconPhoto } from '@tabler/icons-react';

/**
 * Cooperatives' own pictures (needing no credit), softened, behind a project with nothing
 * shared yet: what the panel will look like, rather than an empty box
 */
const SHARED_EMPTY_PHOTOS = ['vicman', 'mutual-aid', 'work-day', 'fray-bentos'];

/** What was shared lately (arriving after the page), or what sharing will look like */
export function LatestFiles({ media }: { media?: Media[] }) {
  const project = useProject();

  return (
    <FoldablePanel
      name="home.shared"
      data-tour="home.shared"
      title={_('Recently shared')}
      icon={IconPhoto}
      tone="accent"
      href={route('media.index')}
    >
      <Deferred data="media" fallback={<Skeleton h={160} radius="lg" />}>
        {media?.length ? (
          <MediaGrid media={media} />
        ) : (
          <div className="shared-empty">
            <div className="shared-empty-photos" aria-hidden>
              {SHARED_EMPTY_PHOTOS.map((photo) => (
                <img key={photo} src={`/images/welcome/${photo}.webp`} alt="" loading="lazy" />
              ))}
            </div>
            <div className="shared-empty-note">
              <p className="ds-empty-title">{_('Nothing shared yet')}</p>
              <p className="ds-caption ds-empty-text">
                {_('Photos of the works, plans and documents, for everyone in the project.')}
              </p>
              {project.can.upload ? (
                <Button component={Link} href={route('media.index', { share: 1 })}>
                  {_('Share something')}
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </Deferred>
    </FoldablePanel>
  );
}
