import { passwordStrength, STRENGTH_WORDS, type StrengthLevel } from './password-strength';

type PasswordStrengthProps = {
  password: string;
  /** The server's only rule, said in words under the field. */
  minLength: number;
};

// Colour of the filled bars for each level (the kit's colours; the word says the level).
const BAR_COLOURS: Record<StrengthLevel, string> = {
  0: 'bg-account-empty',
  1: 'bg-account-weak',
  2: 'bg-account-fair',
  3: 'bg-account-strong',
  4: 'bg-account-very-strong',
};

/**
 * The strength meter of the sign-up form (SPEC § 8 bis): 4 bars and a word (Weak, Fair, Strong,
 * Very strong). Read with the field (it is in its description), not announced at every key: that
 * would interrupt the typing. The rule itself (12 characters) is always written.
 */
export function PasswordStrength({ password, minLength }: PasswordStrengthProps) {
  const level = passwordStrength(password);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2.5">
        <div aria-hidden="true" className="flex grow gap-1">
          {[1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className={`h-1.5 flex-1 rounded-full ${
                bar <= level ? BAR_COLOURS[level] : BAR_COLOURS[0]
              }`}
            />
          ))}
        </div>
        {/* The word is the information; the colours only decorate it. */}
        <span className="min-w-20 text-right text-island-label font-semibold text-island-ink">
          {level === 0 ? '' : STRENGTH_WORDS[level]}
          {level !== 0 && <span className="sr-only"> password</span>}
        </span>
      </div>
      <p className="text-island-label text-island-ink-soft">At least {minLength} characters.</p>
    </div>
  );
}
