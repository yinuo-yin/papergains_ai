import { lazy } from 'react';
import type { TickerEarnings } from '../../types';
import { Modal } from '../ui/Modal';
import { CompanySnapshot } from './CompanySnapshot';
import { LazyArea } from '../ui/LazyArea';

// The window opens at once; the earnings detail and its chart follow.
const TickerDetail = lazy(() => import('./EarningsPanel').then(m => ({ default: m.TickerDetail })));

interface Props {
  ticker: string;
  earnings: TickerEarnings | undefined;
  finnhubKey: string | null;
  onClose: () => void;
}

export function CompanyModal({ ticker, earnings, finnhubKey, onClose }: Props) {
  return (
    <Modal title={ticker} maxWidth={720} onClose={onClose}>
      {earnings && <LazyArea><TickerDetail e={earnings} /></LazyArea>}
      <CompanySnapshot ticker={ticker} finnhubKey={finnhubKey} />
    </Modal>
  );
}
