import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { queryClient } from './lib/queryClient';
import { ErrorBoundary } from './components/ErrorBoundary';
import App from './App';
import './index.css';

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
              // Retro-window toasts to match the rest of the UI.
              style: {
                fontFamily: "'Space Mono', monospace",
                fontWeight: 700,
                fontSize: '13px',
                background: '#FCF8F0',
                color: '#1E1E1C',
                border: '2.5px solid #1E1E1C',
                borderRadius: 10,
                boxShadow: '4px 4px 0 0 #1E1E1C',
                padding: '8px 12px',
              },
              success: { iconTheme: { primary: '#4E7F3E', secondary: '#FCF8F0' } },
              error: { iconTheme: { primary: '#D9543A', secondary: '#FCF8F0' } },
            }}
          />
        </BrowserRouter>
      </ErrorBoundary>
    </QueryClientProvider>
  </React.StrictMode>
);
