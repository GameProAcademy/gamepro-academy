// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { lessonBlock } from '@gamepro/shared';
import i18n from '../../i18n';
import {
  BudgetBlock,
  ContractBlock,
  MediaKitBlock,
  num,
  priceOf,
  PricingBlock,
  ScoreboardBlock,
} from './ResultsTools';

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage('pt-BR');
});
afterEach(cleanup);
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('results tools', () => {
  it('reads numbers typed in any of the five languages', () => {
    expect(num('1.234,5')).toBe(1234.5);
    expect(num('1,234.5')).toBe(1234.5);
    expect(num('12.400')).toBe(12400);
    expect(num('1,5')).toBe(1.5);
    expect(num('0.80')).toBe(0.8);
    expect(num('-3')).toBe(3);
    expect(num('abc')).toBe(0);
  });

  it('pricing: the floor wins when the audience is worth less, and extras add up', () => {
    const live = { viewers: '200', rate: '1', hours: '2' };
    expect(priceOf(live).mid).toBe(400);
    expect(priceOf({ ...live, work: '10', floor: '50' }).mid).toBe(500);
    expect(priceOf({ ...live, exclusive: true, rush: true }).mid).toBeCloseTo(600);
    render(<PricingBlock b={{ type: 'pricing', id: 'preco', title: 'Preço' }} />);
    type('Horas de trabalho no total', '10');
    type('Mínimo por hora', '30');
    expect(screen.getByText(/abaixo do seu piso/)).toBeTruthy();
    expect(screen.getAllByText(/R\$\s300/).length).toBeGreaterThan(0);
  });

  it('budget: splits the income and warns when the pots do not add up to 100%', () => {
    const pots = [
      { label: 'Impostos', percent: 25, tip: 'a' },
      { label: 'Vida', percent: 75, tip: 'b' },
    ];
    render(<BudgetBlock b={{ type: 'budget', id: 'potes', title: 'Potes', pots }} />);
    type('Valor', '1.000');
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByText(/R\$\s250/)).toBeTruthy();
    type('Vida (%)', '60');
    expect(screen.getByText('Falta dar destino a 15%.')).toBeTruthy();
    type('Custo do mês para viver', '500');
    type('Quanto já tem na reserva', '1250');
    expect(screen.getByText('2,5')).toBeTruthy();
    expect(
      lessonBlock.safeParse({ type: 'budget', id: 'xx', title: 'x', pots: pots.slice(0, 1) })
        .success,
    ).toBe(false);
  });

  it('contract: only reviews when every clause is marked, then counts the traps', () => {
    const clauses = [0, 1, 2].map((risk) => ({
      title: `C${risk}`,
      text: 't',
      risk,
      why: `motivo ${risk}`,
      fix: 'f',
    }));
    render(<ContractBlock b={{ type: 'contract', id: 'ct', title: 'T', doc: 'Doc', clauses }} />);
    const go = screen.getByRole('button', { name: 'Ver a análise' }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    screen.getAllByRole('button', { name: 'Não assino' }).forEach((b) => fireEvent.click(b));
    fireEvent.click(go);
    expect(screen.getByText('1/3')).toBeTruthy();
    expect(screen.getByText('Você achou 1 das 1 armadilhas graves.')).toBeTruthy();
    expect(screen.getByText(/motivo 1/)).toBeTruthy();
  });

  it('scoreboard: one row per month, with the trend', () => {
    const metrics = [
      { label: 'Média', hint: 'h' },
      { label: 'Vídeos', hint: 'h' },
    ];
    render(<ScoreboardBlock b={{ type: 'scoreboard', id: 'placar', title: 'P', metrics }} />);
    for (const [m, v] of [
      ['2026-10', '20'],
      ['2026-12', '34'],
      ['2026-12', '35'],
    ] as const) {
      type('Mês', m);
      type('Média', v);
      fireEvent.click(screen.getByRole('button', { name: 'Guardar o mês' }));
    }
    expect(screen.getByText(/^De 20 em .* para 35 em /)).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('media kit: keeps the fields on the device', () => {
    const b = { type: 'mediakit' as const, id: 'kit', title: 'Kit' };
    const { unmount } = render(<MediaKitBlock b={b} />);
    type('Nome e apelido', 'Bia');
    unmount();
    render(<MediaKitBlock b={b} />);
    expect((screen.getByLabelText('Nome e apelido') as HTMLInputElement).value).toBe('Bia');
  });
});
