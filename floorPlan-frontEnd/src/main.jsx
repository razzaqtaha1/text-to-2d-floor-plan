import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.jsx';

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    window.location.reload();
  }
});


const rootElement = document.getElementById('root');

createRoot(rootElement).render(
 
  <StrictMode>
    <App />
  </StrictMode>
);
