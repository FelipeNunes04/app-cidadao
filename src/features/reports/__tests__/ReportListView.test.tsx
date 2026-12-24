import { fireEvent, render, screen } from '@testing-library/react-native';

import type { LocalReport } from '@/domain/report';

import { ReportListView, type ListState } from '../ReportListView';

const report = (overrides: Partial<LocalReport> = {}): LocalReport => ({
  id: 'r1',
  userId: 'u1',
  category: 'buraco',
  description: 'Buraco na esquina',
  latitude: -23.5,
  longitude: -46.6,
  addressText: 'Rua das Flores, 10 - Centro',
  photoPath: null,
  status: 'aberto',
  protocolNumber: null,
  createdAt: '2026-12-24T10:00:00.000Z',
  updatedAt: '2026-12-24T10:00:00.000Z',
  deletedAt: null,
  localPhotoUri: null,
  syncState: 'synced',
  everSynced: true,
  syncAttempts: 0,
  nextAttemptAt: null,
  lastError: null,
  ...overrides,
});

async function renderList(state: ListState) {
  const handlers = { onRefresh: jest.fn(), onOpen: jest.fn(), onCreate: jest.fn() };
  await render(<ReportListView state={state} refreshing={false} {...handlers} />);
  return handlers;
}

describe('ReportListView', () => {
  it('shows the loading state', async () => {
    await renderList({ status: 'loading' });
    expect(screen.getByTestId('state-loading')).toBeTruthy();
  });

  it('shows the error state with a retry action', async () => {
    const onRetry = jest.fn();
    await renderList({ status: 'error', message: 'Falhou', onRetry });
    expect(screen.getByText('Falhou')).toBeTruthy();
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(onRetry).toHaveBeenCalled();
  });

  it('shows the empty state with a call to action', async () => {
    const { onCreate } = await renderList({ status: 'ready', reports: [] });
    expect(screen.getByTestId('state-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('empty-create'));
    expect(onCreate).toHaveBeenCalled();
  });

  it('lists reports and flags the ones waiting to be sent', async () => {
    const { onOpen } = await renderList({
      status: 'ready',
      reports: [report(), report({ id: 'r2', category: 'iluminacao', description: 'Poste apagado', syncState: 'pending' })],
    });

    expect(screen.getByText('Buraco na via')).toBeTruthy();
    expect(screen.getByText('Iluminação pública')).toBeTruthy();
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(1);

    await fireEvent.press(screen.getByText('Poste apagado'));
    expect(onOpen).toHaveBeenCalledWith('r2');
  });
});
