import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CarThingBezel } from './components/CarThingBezel';
import { useMockNocturneDaemon } from './hooks/useMockNocturneDaemon';
import './index.css';

function MediaThangKioskApp() {
  const daemon = useMockNocturneDaemon();
  return <CarThingBezel daemon={daemon} deviceOnly />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MediaThangKioskApp />
  </StrictMode>
);
