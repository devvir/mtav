import { router } from '@inertiajs/react';
import { useState } from 'react';
import { confirm, type ConfirmOptions } from './dialogs';

type RemovalOptions = NonNullable<Parameters<typeof router.delete>[1]> & {
  /** What is being taken away, among several the page offers (the address, by default) */
  key?: string;
};

/**
 * Taking something away, asked first: once asked, the same is never sent twice (nor anything
 * else meanwhile), and one already gone (taken away elsewhere meanwhile) is no error, the
 * page simply reads again. `removing` says which is on its way.
 */
export function useRemoval() {
  const [removing, setRemoving] = useState<string | null>(null);

  const remove = async (
    url: string,
    question: ConfirmOptions,
    { key = url, ...visit }: RemovalOptions = {},
  ) => {
    if (removing || !(await confirm({ danger: true, ...question }))) return;
    setRemoving(key);
    router.delete(url, {
      ...visit,
      onHttpException: (response) => {
        if (response.status !== 404) return visit.onHttpException?.(response);
        router.reload();
        return false;
      },
      onFinish: (finished) => {
        setRemoving(null);
        visit.onFinish?.(finished);
      },
    });
  };

  return { removing, remove };
}
