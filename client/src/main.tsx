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
              style: {
                fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
                fontWeight: 500,
                fontSize: '14px',
                background: '#1A2124',
                color: '#E9F4EF',
                border: '2px solid #34424A',
                borderRadius: 6,
                boxShadow: '0 4px 0 0 #0A0C0D',
                padding: '8px 12px',
              },
              success: { iconTheme: { primary: '#30E1B9', secondary: '#0A0C0D' } },
              error: { iconTheme: { primary: '#F04F78', secondary: '#0A0C0D' } },
            }}
          />
        </BrowserRouter>
      </ErrorBoundary>
    </QueryClientProvider>
  </React.StrictMode>
);
