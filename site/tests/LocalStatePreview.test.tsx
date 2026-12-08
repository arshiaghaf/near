import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocalStatePreview } from '@/components/LocalStatePreview';

describe('LocalStatePreview', () => {
  it('previews all public authentication states without a request', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<LocalStatePreview />);

    await user.click(screen.getByRole('button', { name: 'Auth ready' }));
    expect(screen.getByText(
      'This little corner has just one person in mind.',
    )).toBeVisible();
    expect(screen.getByText('Let’s make sure it’s really you.')).toBeVisible();
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Auth ready' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(screen.getByText('Just a moment…')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Verify' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Auth failure' }));
    expect(screen.getByText(
      'That didn’t work. Let’s try again.',
    )).toBeVisible();
    expect(screen.getByRole('button', { name: 'Verify' })).toBeEnabled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('opens on the monkey with no note replay action', () => {
    render(<LocalStatePreview />);
    expect(document.querySelector('[data-view="experience"]')).toHaveAttribute('data-state', 'ready');
    expect(document.querySelector('.brand-mark')?.closest('button')).toBeNull();
  });
});
