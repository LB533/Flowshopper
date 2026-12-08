import type { Preferences } from './preferences.schemas';

/** The attributes of <html> that globals.css reads to adapt the display (#48). */
export type DisplayAttributes = {
  text: 'large' | 'normal';
  contrast: 'high' | 'normal';
  targets: 'large' | 'normal';
};

/** The display the villager declared; a visitor (null) gets the default one. */
export function displayAttributes(preferences: Preferences | null): DisplayAttributes {
  return {
    text: preferences?.largeText ? 'large' : 'normal',
    contrast: preferences?.highContrast ? 'high' : 'normal',
    targets: preferences?.largeTargets ? 'large' : 'normal',
  };
}
