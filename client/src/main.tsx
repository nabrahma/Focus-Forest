import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { queryClient } from './lib/queryClient';
import { ErrorBoundary } from './components/ErrorBoundary';
import App from './App';
import './index.css';
import { applyReadable } from './lib/readable';
import { installErrorReporting } from './lib/telemetry';

installErrorReporting();

applyReadable();
import { registerServiceWorker } from './lib/pwa';

registerServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <BrowserRouter>
          <App />
          <Toaster
            position="top-center"
            toastOptions={{
              duration: 3200,
              style: {
                fontFamily: "'DotGothic16', ui-monospace, monospace",
                fontSize: '16px',
                background: '#EEEDE3',
                color: '#0D0D14',
                border: '3px solid #0D0D14',
                borderRadius: 0,
                boxShadow: '4px 4px 0 0 #0D0D14',
                padding: '8px 12px',
              },
              success: { iconTheme: { primary: '#36B537', secondary: '#EEEDE3' } },
              error: { iconTheme: { primary: '#2244F2', secondary: '#EEEDE3' } },
            }}
          />
        </BrowserRouter>
      </ErrorBoundary>
    </QueryClientProvider>
  </React.StrictMode>
);
