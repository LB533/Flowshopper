'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { apiSend } from '@/lib/api/browser';
import { AccountField } from './account-field';
import { EyeIcon, KeyIcon, MailIcon, PlaneIcon, ShieldIcon, SparklesIcon } from './account-icons';
import { accountSchema, MIN_PASSWORD_LENGTH } from './auth.schemas';
import {
  errorsFromFailure,
  FIELD_ORDER,
  validateFields,
  type AuthErrors,
  type AuthMode,
} from './auth-form-logic';
import { PasswordStrength } from './password-strength-meter';

type AuthFormProps = {
  mode: AuthMode;
  /** Where to go once logged in: the page the customer came from, already checked. */
  next: string;
};

const TEXTS = {
  login: {
    submit: 'Set off to my island',
    sending: 'Setting off…',
    icon: <PlaneIcon size={20} />,
  },
  signup: {
    submit: 'Create my passport',
    sending: 'Creating your passport…',
    icon: <SparklesIcon />,
  },
} as const;

/**
 * The login and sign-up form (#106, SPEC § 8 bis). Checked with the server's rules before
 * sending (and, at sign-up, the confirmation and the terms), then sent to `POST /auth/login` or
 * `/auth/signup`, which sets the session cookie. A wrong field gets its message under it and the
 * focus; the fields keep what was typed.
 */
export function AuthForm({ mode, next }: AuthFormProps) {
  const router = useRouter();
  const texts = TEXTS[mode];
  const isSignUp = mode === 'signup';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const [isPasswordShown, setIsPasswordShown] = useState(false);
  const [errors, setErrors] = useState<AuthErrors>({});
  const [isSending, setIsSending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);

  // Shows the errors and puts the focus on the first wrong field, so the customer is where the
  // problem is. A message for the whole form is announced by its role="alert".
  function showErrors(found: AuthErrors) {
    setErrors(found);
    // Built here, in the event, not during render: refs are only read outside render.
    const inputs = {
      email: emailRef,
      password: passwordRef,
      confirmation: confirmationRef,
      terms: termsRef,
    };
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) inputs[first].current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = { email, password };
    const invalid = validateFields(
      mode,
      fields,
      isSignUp ? { confirmation, hasAcceptedTerms } : undefined,
    );
    if (Object.keys(invalid).length > 0) {
      showErrors(invalid);
      return;
    }

    setErrors({});
    setIsSending(true);
    // Only the email and the password: the confirmation and the terms stay in the form.
    const result = await apiSend(`/auth/${mode}`, {
      method: 'POST',
      body: fields,
      dataSchema: accountSchema,
    });
    if (!result.success) {
      setIsSending(false);
      showErrors(errorsFromFailure(mode, result));
      return;
    }
    // Logged in: back to where the customer was, then the Server Components read the session
    // again (the account button of every bar). A new villager first goes through the
    // preferences onboarding (#32), which ends on that page.
    router.replace(isSignUp ? `/welcome?next=${encodeURIComponent(next)}` : next);
    router.refresh();
  }

  // The eye of the kit: one button per password field, both show or hide the two fields.
  const eyeButton = (
    <button
      type="button"
      aria-pressed={isPasswordShown}
      onClick={() => setIsPasswordShown(!isPasswordShown)}
      className="flex size-island-target shrink-0 cursor-pointer items-center justify-center rounded-island-control text-account-field-edge hover:bg-white"
    >
      <EyeIcon />
      <span className="sr-only">Show the password</span>
    </button>
  );
  const passwordType = isPasswordShown ? 'text' : 'password';

  return (
    // noValidate: the browser's own bubbles are replaced by the messages under the fields, which
    // screen readers announce and which stay on screen.
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-3.5">
      {errors.form && (
        <p
          role="alert"
          className="rounded-account-field border-2 border-danger-on-light bg-white px-4 py-3 text-island-ui font-medium text-danger-on-light"
        >
          {errors.form}
        </p>
      )}

      <AccountField
        ref={emailRef}
        id="email"
        name="email"
        label="Email address"
        icon={<MailIcon />}
        type="email"
        autoComplete="email"
        inputMode="email"
        spellCheck={false}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
      />

      <AccountField
        ref={passwordRef}
        id="password"
        name="password"
        label="Secret password"
        icon={<KeyIcon />}
        type={passwordType}
        autoComplete={isSignUp ? 'new-password' : 'current-password'}
        hint={
          isSignUp ? (
            <PasswordStrength password={password} minLength={MIN_PASSWORD_LENGTH} />
          ) : undefined
        }
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={errors.password}
        action={eyeButton}
      />

      {isSignUp && (
        <>
          <AccountField
            ref={confirmationRef}
            id="confirmation"
            name="confirmation"
            label="Confirm the password"
            icon={<ShieldIcon />}
            type={passwordType}
            autoComplete="new-password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            error={errors.confirmation}
            action={eyeButton}
          />

          <div className="flex flex-col gap-1">
            <label className="flex min-h-island-target cursor-pointer items-start gap-2.5 pt-1 text-island-ui leading-normal">
              <input
                ref={termsRef}
                type="checkbox"
                checked={hasAcceptedTerms}
                onChange={(event) => setHasAcceptedTerms(event.target.checked)}
                aria-invalid={errors.terms ? true : undefined}
                aria-describedby={errors.terms ? 'terms-error' : undefined}
                className="mt-0.5 size-5 shrink-0 accent-account-green"
              />
              {/* The kit links the two texts; their pages do not exist yet (#57). */}
              <span>I accept the terms of sale and the privacy policy of the island.</span>
            </label>
            {errors.terms && (
              <p
                id="terms-error"
                role="alert"
                className="px-1 text-island-ui font-medium text-danger-on-light"
              >
                {errors.terms}
              </p>
            )}
          </div>
        </>
      )}

      {/* The kit's big green button, darkened for its white text (7:1), on a darker edge. */}
      <button
        type="submit"
        disabled={isSending}
        className="mt-1 flex h-12 cursor-pointer items-center justify-center gap-2.5 rounded-account-button border-b-4 border-account-button-edge bg-account-green font-display text-island-brand font-medium text-white disabled:cursor-wait"
      >
        {isSending ? texts.sending : texts.submit}
        {texts.icon}
      </button>
    </form>
  );
}
