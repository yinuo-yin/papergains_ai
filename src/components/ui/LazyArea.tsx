import { Component, Suspense, type ReactNode } from 'react';
import { t } from '../../i18n';

const NOTE: React.CSSProperties = { margin: 0, padding: '20px', fontSize: '14px', color: 'var(--text-dim)' };

/**
 * Holds a part of the app that loads on demand. A failed download (offline, or a newer release has
 * replaced the file) says so here instead of blanking the whole page.
 */
export class LazyArea extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <p role="alert" style={NOTE}>
          {t().common.loadFailed}{' '}
          <button className="btn btn-sm" onClick={() => window.location.reload()}>{t().common.reload}</button>
        </p>
      );
    }
    return <Suspense fallback={<p style={NOTE}>{t().common.loading}</p>}>{this.props.children}</Suspense>;
  }
}
