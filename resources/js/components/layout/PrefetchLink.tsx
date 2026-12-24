import { Link } from '@inertiajs/react';
import { forwardRef, type ComponentProps } from 'react';

/** A link that loads its page as soon as the pointer rests on it, so the click is instant */
export const PrefetchLink = forwardRef<HTMLAnchorElement, ComponentProps<typeof Link>>(
  function PrefetchLink(props, ref) {
    return <Link ref={ref} prefetch cacheFor="20s" {...props} />;
  },
);
