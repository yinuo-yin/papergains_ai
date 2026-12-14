import { describe, it, expect } from 'vitest';
import { migrateTierColors } from './signalStorage';
import { DEFAULT_SIGNAL_CONFIG } from '../types';

describe('migrateTierColors', () => {
  it('maps the old amber/orange/green defaults to the red scale and keeps custom colors', () => {
    const old = {
      ...DEFAULT_SIGNAL_CONFIG,
      drawdownTiers: [
        { label: 'watch', threshold: -0.15, color: '#F59E0B' },
        { label: 'approaching', threshold: -0.2, color: '#f97316' },
        { label: 'trigger', threshold: -0.3, color: '#34D399' },
        { label: 'custom', threshold: -0.4, color: '#123456' },
      ],
    };
    expect(migrateTierColors(old).drawdownTiers.map(t => t.color)).toEqual(['#A21CAF', '#F08C00', '#D62828', '#123456']);
  });
});
