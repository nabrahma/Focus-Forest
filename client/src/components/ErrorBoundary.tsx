import { Component, ErrorInfo, ReactNode } from 'react';
import { reportError } from '../lib/telemetry';

interface Props {
  children?: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(_: Error): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
    reportError(error, 'render');
  }

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#F1E9D8', padding: '20px', textAlign: 'center' }}>
          <h1 style={{ fontFamily: "'Space Mono', monospace", fontSize: '24px', fontWeight: 700, color: '#1E1E1C', marginBottom: '16px' }}>
            Something went wrong.
          </h1>
          <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '14px', color: '#1E1E1C', marginBottom: '24px' }}>
            An unexpected error occurred. Please refresh the page.
          </p>
          <button 
            onClick={() => window.location.reload()}
            style={{ 
              background: '#A8D5D3',
              color: '#1E1E1C',
              border: '2.5px solid #1E1E1C',
              boxShadow: '4px 4px 0 #1E1E1C',
              padding: '12px 24px',
              borderRadius: '10px',
              fontFamily: "'Space Mono', monospace", 
              fontWeight: 700, 
              cursor: 'pointer', 
              textTransform: 'uppercase' 
            }}
          >
            Refresh Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
