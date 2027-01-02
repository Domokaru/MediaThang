import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { CarThingBezel } from './components/CarThingBezel';
import { useMockNocturneDaemon } from './hooks/useMockNocturneDaemon';
import './index.css';

class KioskErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MediaThang kiosk render error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="w-screen h-screen bg-[#11161C] text-slate-100 flex flex-col items-center justify-center p-8 text-center">
          <div className="text-2xl font-bold tracking-tight mb-2">MediaThang UI Recovery</div>
          <div className="text-sm text-slate-400 max-w-md mb-6 break-words">
            {this.state.error.message || 'Unexpected display error'}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-6 py-3 rounded-xl bg-sky-500 text-slate-950 font-semibold text-base"
          >
            Reload MediaThang
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function MediaThangKioskApp() {
  const daemon = useMockNocturneDaemon();
  return <CarThingBezel daemon={daemon} deviceOnly />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <KioskErrorBoundary>
      <MediaThangKioskApp />
    </KioskErrorBoundary>
  </StrictMode>
);
