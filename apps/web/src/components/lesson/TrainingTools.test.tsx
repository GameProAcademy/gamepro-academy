// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import {
  BoardBlock,
  ChartBlock,
  HotspotsBlock,
  MatchLogBlock,
  OrderBlock,
  PlannerBlock,
  shuffled,
  TimerBlock,
} from './TrainingTools';

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage('pt-BR');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('training tools', () => {
  it('planner: paints, sums the hours, loads a template and keeps it on the device', () => {
    const b = {
      type: 'planner' as const,
      id: 'semana',
      title: 'Minha semana',
      slotMinutes: 30,
      slots: ['18:00', '18:30', '19:00'],
      activities: [
        { label: 'Foco', color: 'lime' as const },
        { label: 'Revisão', color: 'teal' as const },
      ],
      presets: [{ label: 'Leve', rows: ['1010100', '1010100', '2020200'] }],
    };
    const { unmount } = render(<PlannerBlock b={b} />);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Seg 18:00: vazio' }));
    expect(screen.getByText('Total da semana: 0,5 h')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Leve' }));
    expect(screen.getByText('Total da semana: 4,5 h')).toBeTruthy();
    unmount();
    render(<PlannerBlock b={b} />);
    expect(screen.getByRole('button', { name: 'Sex 19:00: Revisão' })).toBeTruthy();
  });

  it('timer: runs the phases by the clock and finishes', () => {
    vi.useFakeTimers();
    render(
      <TimerBlock
        b={{
          type: 'timer',
          id: 't',
          title: 'Sessão',
          phases: [
            { label: 'Aquecer', seconds: 60, kind: 'warmup' },
            { label: 'Foco', seconds: 90, kind: 'focus' },
          ],
        }}
      />,
    );
    expect(screen.getByRole('timer').textContent).toBe('1:00');
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    act(() => void vi.advanceTimersByTime(30_000));
    expect(screen.getByRole('timer').textContent).toBe('0:30');
    act(() => void vi.advanceTimersByTime(31_000));
    expect(screen.getByRole('timer').textContent).toMatch(/^1:(29|30)$/);
    act(() => void vi.advanceTimersByTime(92_000));
    expect(screen.getByText('Sessão completa!')).toBeTruthy();
  });

  it('match journal: finds the biggest leak after five matches', () => {
    render(
      <MatchLogBlock
        b={{ type: 'matchlog', id: 'd', title: 'Diário', categories: ['Decisão', 'Mira', 'Time'] }}
      />,
    );
    const add = (cat: string) => {
      fireEvent.change(screen.getByRole('combobox'), { target: { value: cat } });
      fireEvent.click(screen.getByRole('button', { name: 'Registrar partida' }));
    };
    ['0', '0', '1', '0'].forEach(add);
    expect(screen.getByText(/Registre mais 1/)).toBeTruthy();
    add('2');
    expect(screen.getByText(/O seu maior vazamento é "Decisão": 60%/)).toBeTruthy();
  });

  it('board: adds a step and saves the explanation', () => {
    render(<BoardBlock b={{ type: 'board', id: 'p', title: 'Prancheta', layout: 'arena' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Nova etapa' }));
    expect(screen.getByRole('button', { name: 'Etapa 2' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Isca e troca' } });
    expect(localStorage.getItem('gpa.tool.p')).toContain('Isca e troca');
  });

  it('order: never starts solved, accepts the right order', () => {
    for (const n of [3, 4, 5, 6, 7]) {
      const s = shuffled(n);
      expect(new Set(s).size).toBe(n);
      expect(s.every((x, i) => x === i)).toBe(false);
    }
    render(
      <OrderBlock
        storeKey="k"
        b={{
          type: 'order',
          id: 'o',
          question: 'Ordem?',
          items: ['A', 'B', 'C'],
          feedback: 'Isso!',
        }}
      />,
    );
    // starts as B, A, C
    fireEvent.click(screen.getByRole('button', { name: 'Subir: A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Conferir' }));
    expect(screen.getByText('Isso!')).toBeTruthy();
  });

  it('hotspots and charts show their texts', () => {
    render(
      <>
        <HotspotsBlock
          b={{
            type: 'hotspots',
            src: 'media/2026/12/11111111-2222-3333-4444-555555555555.webp',
            alt: 'postura',
            points: [
              { x: 10, y: 10, title: 'Tela', md: 'Na altura dos olhos' },
              { x: 50, y: 50, title: 'Costas', md: 'Apoiadas' },
            ],
          }}
        />
        <ChartBlock
          b={{
            type: 'chart',
            kind: 'bar',
            title: 'Horas',
            unit: 'h',
            labels: ['Mito', 'Real'],
            series: [{ name: 'h', values: [12, 5.28] }],
          }}
        />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: '2. Costas' }));
    expect(screen.getByText('Apoiadas')).toBeTruthy();
    expect(screen.getByText('5,28h')).toBeTruthy();
  });
});
