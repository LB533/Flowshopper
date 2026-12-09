import { Suspense } from 'react';
import { displayAttributes } from './display-logic';
import { DisplaySync } from './display-sync';
import { readPreferences } from './read-preferences';

/**
 * Applies the display the villager declared (#48) to the whole store: data attributes on <html>,
 * read by globals.css. Put once, in the root layout. A visitor, or a server that does not answer,
 * keeps the default display.
 */
export function DisplayPreferences() {
  return (
    <Suspense fallback={null}>
      <DisplayFromServer />
    </Suspense>
  );
}

async function DisplayFromServer() {
  const result = await readPreferences();
  const attributes = displayAttributes(result.success ? result.data : null);
  return (
    <>
      {/* Runs as soon as it arrives, before the page is interactive: no flash of the default
          display. Only our own fixed words go in it. */}
      <script
        dangerouslySetInnerHTML={{
          __html: `Object.assign(document.documentElement.dataset,${JSON.stringify(attributes)})`,
        }}
      />
      <DisplaySync attributes={attributes} />
    </>
  );
}
