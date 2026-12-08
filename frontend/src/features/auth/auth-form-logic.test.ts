import { describe, expect, it } from 'vitest';
import { errorsFromFailure, nextPath, validateFields } from './auth-form-logic';

describe('validateFields', () => {
  it('accepts a valid email and a password of 12 characters at sign-up', () => {
    expect(validateFields('signup', { email: 'Tom@Nook.test ', password: '123456789012' })).toEqual(
      {},
    );
  });

  it('asks for 12 characters at sign-up, but any password at login', () => {
    const fields = { email: 'tom@nook.test', password: 'short' };

    expect(validateFields('signup', fields)).toEqual({
      password: 'The password must be at least 12 characters',
    });
    expect(validateFields('login', fields)).toEqual({});
  });

  it('checks the confirmation and the terms at sign-up', () => {
    const fields = { email: 'tom@nook.test', password: '123456789012' };

    expect(
      validateFields('signup', fields, { confirmation: '123456789012', hasAcceptedTerms: true }),
    ).toEqual({});
    expect(
      validateFields('signup', fields, { confirmation: '12345678901', hasAcceptedTerms: false }),
    ).toEqual({
      confirmation: 'The two passwords are not the same',
      terms: 'Accept the terms to create your account',
    });
  });

  it('gives one message per field', () => {
    expect(validateFields('login', { email: 'not an email', password: '' })).toEqual({
      email: 'Enter a valid email address',
      password: 'Enter your password',
    });
  });
});

describe('errorsFromFailure', () => {
  it('puts the field errors of the server under their field', () => {
    const failure = {
      success: false as const,
      code: 400,
      message: 'Invalid request',
      errors: [{ field: 'email', message: 'Enter a valid email address' }],
    };

    expect(errorsFromFailure('signup', failure)).toEqual({
      email: 'Enter a valid email address',
    });
  });

  it('says once that the email or the password is wrong', () => {
    const failure = { success: false as const, code: 401, message: 'Email or password incorrect' };

    expect(errorsFromFailure('login', failure)).toEqual({ form: 'Email or password incorrect' });
  });

  it('puts an email already taken under the email', () => {
    const failure = {
      success: false as const,
      code: 409,
      message: 'An account already exists with this email',
    };

    expect(errorsFromFailure('signup', failure)).toEqual({
      email: 'An account already exists with this email',
    });
  });

  it('says when the server cannot be reached', () => {
    const failure = { success: false as const, code: 0, message: 'Site server unreachable' };

    expect(errorsFromFailure('login', failure).form).toMatch(/cannot reach its server/);
  });
});

describe('nextPath', () => {
  it('goes back to the page of the store the customer came from', () => {
    expect(nextPath('/place/market?section=food-fruits-vegetables&page=2')).toBe(
      '/place/market?section=food-fruits-vegetables&page=2',
    );
  });

  it('goes to the island when there is no page, or another site', () => {
    expect(nextPath(undefined)).toBe('/');
    expect(nextPath(['/a', '/b'])).toBe('/');
    expect(nextPath('https://evil.test')).toBe('/');
    expect(nextPath('//evil.test')).toBe('/');
    expect(nextPath('/\\evil.test')).toBe('/');
  });

  it('never goes back to a login or sign-up form', () => {
    expect(nextPath('/login?next=/')).toBe('/');
    expect(nextPath('/signup')).toBe('/');
  });
});
