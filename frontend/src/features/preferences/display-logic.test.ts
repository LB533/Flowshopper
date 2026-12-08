import { describe, expect, it } from 'vitest';
import { displayAttributes } from './display-logic';
import { NOTHING_DECLARED } from './preferences.schemas';

describe('displayAttributes', () => {
  it('gives a visitor the default display', () => {
    expect(displayAttributes(null)).toEqual({
      text: 'normal',
      contrast: 'normal',
      targets: 'normal',
    });
  });

  it('follows each declared need on its own', () => {
    const preferences = { ...NOTHING_DECLARED, largeText: true, largeTargets: true };

    expect(displayAttributes(preferences)).toEqual({
      text: 'large',
      contrast: 'normal',
      targets: 'large',
    });
  });
});
