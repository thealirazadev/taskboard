import type { KeyboardEvent } from 'react';

/**
 * A form key handler that runs `onCancel` when Escape is pressed anywhere in
 * the form. Escape that ends an IME composition is left to the input method.
 */
export function cancelOnEscape(
  onCancel: () => void,
): (event: KeyboardEvent<HTMLElement>) => void {
  return (event) => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onCancel();
  };
}
