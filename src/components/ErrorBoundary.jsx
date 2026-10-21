import React from 'react';

/**
 * Enterprise Error Boundary to prevent "blank page" white-screen crashes.
 * Catches unhandled JavaScript exceptions in the component tree and renders
 * a graceful recovery card with diagnostic details and a "Return to Dashboard" button.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught unhandled exception:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      try {
        sessionStorage.setItem('mycfo_active_section', 'dashboard');
        sessionStorage.setItem('mycfo_active_tab', 'portfolio');
      } catch {}
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      const errorMsg = this.state.error?.message || 'An unexpected rendering error occurred';
      const sectionName = this.props.sectionName || 'Application View';

      return (
        <div style={{
          minHeight: '60vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '32px 16px',
          fontFamily: 'Inter, system-ui, sans-serif'
        }}>
          <div style={{
            maxWidth: '560px',
            width: '100%',
            background: '#ffffff',
            borderRadius: '24px',
            border: '1px solid rgba(186, 26, 26, 0.2)',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.08)',
            padding: '32px',
            textAlign: 'center'
          }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'rgba(186, 26, 26, 0.1)',
              color: '#ba1a1a',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '28px',
              marginBottom: '16px'
            }}>
              ⚠️
            </div>

            <h2 style={{
              fontSize: '20px',
              fontWeight: 800,
              color: '#181c1a',
              margin: '0 0 8px 0'
            }}>
              {sectionName} Encountered an Issue
            </h2>

            <p style={{
              fontSize: '13px',
              color: '#5f6c65',
              lineHeight: 1.6,
              margin: '0 0 20px 0'
            }}>
              MyCFO safely isolated this component error to protect your local database and family office records from corruption.
            </p>

            <div style={{
              background: '#f8faf6',
              borderRadius: '14px',
              padding: '12px 16px',
              border: '1px solid rgba(190, 201, 194, 0.4)',
              textAlign: 'left',
              marginBottom: '24px',
              overflowX: 'auto'
            }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#ba1a1a', fontFamily: 'monospace', wordBreak: 'break-word' }}>
                {errorMsg}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={this.handleReset}
                style={{
                  background: '#004532',
                  color: '#ffffff',
                  border: 'none',
                  padding: '10px 22px',
                  borderRadius: '14px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <span>↻</span>
                <span>Return to Dashboard</span>
              </button>

              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  background: 'transparent',
                  color: '#404944',
                  border: '1px solid #bec9c2',
                  padding: '10px 20px',
                  borderRadius: '14px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
