import { expect, it, vi } from 'vitest';
vi.mock('../src/lib/audioMatchingEngine', () => ({ getFaultNarrative: vi.fn() }));
import { reportFindingStatus } from '../src/lib/reportGenerator';
it('keeps tentative results tentative in exported reports', () => {
  expect(reportFindingStatus([{ isPossibleOnly: true }])).toBe('POSSIBLE TRACE - CHECK REQUIRED');
  expect(reportFindingStatus([{ isPossibleOnly: false }])).toBe('ANOMALY INDICATION - VERIFY');
  expect(reportFindingStatus([])).toBe('NO SUPPORTED ANOMALY');
  expect(reportFindingStatus(null)).toBe('NO SUPPORTED ANOMALY');
});
