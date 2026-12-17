import { useEffect, useState } from "react";

/**
 * Returns `value` only after it has stopped changing for `delay` milliseconds.
 * Useful to avoid firing a request on every keystroke.
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    // Schedule the update for when the value has been stable for `delay` ms.
    const timeoutId = setTimeout(() => setDebouncedValue(value), delay);

    // Cleanup runs before the next effect (when `value` or `delay` changes)
    // and on unmount. Cancelling the pending timeout here is what makes this
    // a debounce: only the last value of a quick burst of changes survives.
    // It also avoids updating state after the component has unmounted.
    return () => clearTimeout(timeoutId);
  }, [value, delay]);

  return debouncedValue;
}
