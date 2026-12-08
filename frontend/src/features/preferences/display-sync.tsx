'use client';

import { useLayoutEffect } from 'react';
import type { DisplayAttributes } from './display-logic';

type DisplaySyncProps = { attributes: DisplayAttributes };

/** Keeps <html> in step when the page is read again (after "Save", a login, a logout). */
export function DisplaySync({ attributes }: DisplaySyncProps) {
  useLayoutEffect(() => {
    Object.assign(document.documentElement.dataset, attributes);
  }, [attributes]);
  return null;
}
