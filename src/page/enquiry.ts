import { asText, specify } from '../maths/specification.ts';
import { serialise, type Store } from '../state.ts';
import { all, find } from './dom.ts';

/** One field, because nothing else is needed to answer. Nothing is sent, and the page says so. */
export function enquiry(store: Store): void {
  const form = find<HTMLFormElement>('[data-enquiry]');
  const sent = find('[data-sent]');
  const email = find<HTMLInputElement>('#email', form);
  const error = find('#email-error', form);

  const problem = (): string => {
    if (email.value.trim() === '') return 'Please write your email address.';
    return email.validity.valid ? '' : 'This address is not complete. It should look like name@example.org.';
  };
  const show = (message: string): void => {
    error.textContent = message;
    error.hidden = message === '';
    email.setAttribute('aria-invalid', String(message !== ''));
    // Named only while it is shown: screen readers also read hidden descriptions.
    if (message) email.setAttribute('aria-describedby', error.id);
    else email.removeAttribute('aria-describedby');
  };

  email.addEventListener('input', () => {
    if (!error.hidden) show(problem());
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const message = problem();
    show(message);
    if (message) {
      sent.hidden = true;
      email.focus();
      return;
    }
    find('[data-out="letter"]', sent).textContent =
      `From: ${email.value.trim()}\n\n${asText(specify(store.state))}`;
    sent.hidden = false;
    sent.focus();
  });
  store.watch(() => (sent.hidden = true));
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function copying(store: Store): void {
  const copied = find('[data-out="copied"]');
  for (const button of all('[data-copy]')) {
    button.addEventListener('click', () => {
      const link = button.dataset.copy === 'link';
      const text = link
        ? `${location.origin}${location.pathname}${serialise(store.state)}`
        : asText(specify(store.state));
      void copy(text).then((done) => {
        copied.textContent = done
          ? link
            ? 'Link copied'
            : 'Specification copied'
          : link
            ? 'The browser refused. The address bar holds the same link.'
            : 'The browser refused. Select the text above instead.';
      });
    });
  }
}
