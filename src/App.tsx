import { AppShell } from './components/AppShell';
import { BoardProvider } from './state/BoardContext';
import { UndoProvider } from './state/UndoContext';

export function App() {
  return (
    <BoardProvider>
      <UndoProvider>
        <AppShell />
      </UndoProvider>
    </BoardProvider>
  );
}
