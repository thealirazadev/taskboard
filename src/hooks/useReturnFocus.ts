import { useEffect, useRef } from 'react';

/**
 * Returns a ref for the button that opens an inline form. When `isOpen` goes
 * from true to false the button is rendered again, and focus moves back to it
 * so keyboard users are not left on the page body.
 */
export function useReturnFocus<T extends HTMLElement>(isOpen: boolean) {
  const ref = useRef<T>(null);
  const wasOpenRef = useRef(isOpen);
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      ref.current?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);
  return ref;
}
