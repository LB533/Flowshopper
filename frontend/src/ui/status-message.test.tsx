import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusMessage } from './status-message';

describe('StatusMessage', () => {
  it('is announced to screen readers', () => {
    render(<StatusMessage>Cart saved</StatusMessage>);

    expect(screen.getByRole('status')).toHaveTextContent('Cart saved');
  });

  it('uses the danger color for errors', () => {
    render(<StatusMessage tone="danger">Payment refused</StatusMessage>);

    expect(screen.getByRole('status')).toHaveClass('text-danger');
  });
});

describe('StatusMessage on a light surface', () => {
  it('keeps the light mode colours', () => {
    render(
      <StatusMessage tone="danger" surface="light">
        Products not loaded
      </StatusMessage>,
    );

    expect(screen.getByRole('status')).toHaveClass('text-danger-on-light');
  });
});
