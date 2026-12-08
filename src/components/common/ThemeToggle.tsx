import { useTheme } from '../../hooks/useTheme';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const shown = theme === 'dark' ? 'Dark' : 'Light';
  const next = theme === 'dark' ? 'light' : 'dark';
  // The name starts with the visible text so voice users can say what they see.
  const label = `${shown} theme, switch to ${next} theme`;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      className="min-h-10 rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium hover:bg-background"
    >
      {shown}
    </button>
  );
}
