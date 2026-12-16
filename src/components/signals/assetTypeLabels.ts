import type { AssetType } from '../../types';

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  stock:           'Stock',
  etf:             'ETF',
  etf_broad:       'ETF (broad)',
  commodity:       'Commodity',
  crypto:          'Crypto',
  thematic_basket: 'Thematic',
  cash:            'Cash',
};
