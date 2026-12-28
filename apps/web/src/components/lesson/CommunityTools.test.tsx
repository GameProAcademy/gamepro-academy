// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import {
  ContactsBlock,
  DialogueBlock,
  fillTemplate,
  MessageBlock,
  PlayerCardBlock,
  RadarBlock,
  SorterBlock,
  wrapText,
} from './CommunityTools';

beforeEach(async () => {
  localStorage.clear();
  await i18n.changeLanguage('pt-BR');
});
afterEach(cleanup);

const join = (tpl: string, v: Record<string, string>) =>
  fillTemplate(tpl, v)
    .map((p) => p.text)
    .join('');

describe('community tools', () => {
  it('fills a template without double punctuation and with a capital at the start', () => {
    expect(join('{a}. Oi, {b}!', { a: 'suporte.', b: 'Bia!' })).toBe('Suporte. Oi, Bia!');
    expect(join('Sou {a}, ok', { a: 'suporte' })).toBe('Sou suporte, ok');
    expect(join('{a} x', {})).toBe(' x');
  });

  it('message: previews, copies the text and keeps the fields on the device', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const b = {
      type: 'message' as const,
      id: 'msg',
      title: 'Mensagens',
      fields: [
        { key: 'nome', label: 'Nome' },
        { key: 'time', label: 'Time' },
      ],
      templates: [
        { label: 'Tryout', subject: 'Teste: {nome}', body: 'Olá, {time}!\n{nome}.' },
        { label: 'Obrigado', body: 'Obrigado, {time}!' },
      ],
    };
    const { unmount } = render(<MessageBlock b={b} />);
    expect(screen.getByText('Faltam 2 campos. O que falta aparece em laranja.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Bia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    expect(writeText).toHaveBeenCalledWith('Olá, [Time]!\nBia.');
    expect(await screen.findByText('Copiado!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Obrigado' }));
    expect(screen.queryByLabelText('Nome')).toBeNull();
    unmount();
    render(<MessageBlock b={b} />);
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Bia');
  });

  it('dialogue: answers move the meter and choose the ending', () => {
    const step = {
      who: 'Caio',
      text: 'E aí?',
      options: [
        { label: 'Boa', reply: 'Valeu', feedback: 'Ajudou', effect: 2 },
        { label: 'Ruim', reply: 'Tá', feedback: 'Piorou', effect: -2 },
      ],
    };
    render(
      <DialogueBlock
        b={{
          type: 'dialogue',
          id: 'd',
          title: 'Conversa',
          meter: 'Confiança',
          steps: [step, step],
          endings: [
            { min: -4, title: 'Mal', md: 'x' },
            { min: 3, title: 'Bem', md: 'y' },
          ],
        }}
      />,
    );
    const meter = () => screen.getByRole('progressbar').getAttribute('aria-valuenow');
    expect(meter()).toBe('50');
    fireEvent.click(screen.getByRole('button', { name: 'Boa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Boa' }));
    expect(meter()).toBe('100');
    expect(screen.getByText('Bem')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ruim' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ruim' }));
    expect(screen.getByText('Mal')).toBeTruthy();
  });

  it('sorter: explains each card and counts the right ones', () => {
    render(
      <SorterBlock
        b={{
          type: 'sorter',
          id: 's',
          question: 'Enviar?',
          buckets: ['Enviar', 'Apagar'],
          cards: [
            { text: 'c1', bucket: 0, why: 'p1' },
            { text: 'c2', bucket: 1, why: 'p2' },
            { text: 'c3', bucket: 1, why: 'p3' },
          ],
        }}
      />,
    );
    for (const next of ['Próxima', 'Próxima', 'Ver resultado']) {
      fireEvent.click(screen.getByRole('button', { name: 'Apagar' }));
      fireEvent.click(screen.getByRole('button', { name: next }));
    }
    expect(screen.getByText('2/3')).toBeTruthy();
  });

  it('radar: keeps the first measurement and shows the difference later', () => {
    const b = {
      type: 'radar' as const,
      id: 'raio',
      title: 'Raio-X',
      axes: ['Um', 'Dois', 'Tres'].map((label) => ({ label, question: 'q', tip: `dica ${label}` })),
    };
    const { unmount } = render(<RadarBlock b={b} />);
    fireEvent.change(screen.getByLabelText('Um'), { target: { value: '2' } });
    expect(screen.getByText('dica Um')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar medição' }));
    unmount();
    render(<RadarBlock b={b} />);
    fireEvent.change(screen.getByLabelText('Um'), { target: { value: '6' } });
    expect(screen.getByText('Um +4')).toBeTruthy();
  });

  it('contacts: adds a person, warns after 30 days and clears with "talked today"', () => {
    localStorage.setItem(
      'gpa.tool.mapa',
      JSON.stringify([{ name: 'Rafael', note: '', stage: 1, last: '2020-01-01T00:00:00Z' }]),
    );
    render(
      <ContactsBlock
        b={{ type: 'contacts', id: 'mapa', title: 'Mapa', stages: ['Perto', 'Longe'] }}
      />,
    );
    expect(screen.getByText(/^1 sem contato/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Falei hoje' }));
    expect(screen.getByText('Todos em dia. Continue assim.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome ou apelido'), { target: { value: 'Bia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar pessoa' }));
    expect(screen.getByRole('button', { name: 'Apagar registro: Bia' })).toBeTruthy();
  });

  it('player card: keeps the fields and wraps long texts', () => {
    const b = { type: 'playercard' as const, id: 'cartao', title: 'Cartão' };
    const { unmount } = render(<PlayerCardBlock b={b} />);
    fireEvent.change(screen.getByLabelText('Apelido'), { target: { value: 'Leo' } });
    unmount();
    render(<PlayerCardBlock b={b} />);
    expect((screen.getByLabelText('Apelido') as HTMLInputElement).value).toBe('Leo');
    const m = (s: string) => s.length;
    expect(wrapText(m, 'um dois tres quatro', 8, 2)).toEqual(['um dois', 'tres…']);
    expect(wrapText(m, 'abcdefghijkl', 5, 1)).toEqual(['abcd…']);
  });
});
