import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import { startAnalytics } from './v2/analytics';
import { TourApp } from './v2/ui/TourApp';
import { V2App } from './v2/V2App';

startAnalytics();

const App = new URLSearchParams(window.location.search).has('tour') ? TourApp : V2App;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
