import type { TickerEarnings } from '../../types';
import { Modal } from '../ui/Modal';
import { CompanySnapshot } from './CompanySnapshot';
import { TickerDetail } from './EarningsPanel';

interface Props {
  ticker: string;
  earnings: TickerEarnings | undefined;
  finnhubKey: string | null;
  onClose: () => void;
}

export function CompanyModal({ ticker, earnings, finnhubKey, onClose }: Props) {
  return (
    <Modal title={ticker} maxWidth={720} onClose={onClose}>
      {earnings && <TickerDetail e={earnings} />}
      <CompanySnapshot ticker={ticker} finnhubKey={finnhubKey} />
    </Modal>
  );
}
