import { describe, expect, it } from 'vitest';
import { embedUrl, parseVideoUrl } from './video';

describe('parseVideoUrl', () => {
  it.each([
    ['https://www.dailymotion.com/video/x8abc12', 'x8abc12'],
    ['https://dai.ly/x8abc12', 'x8abc12'],
    ['https://www.dailymotion.com/embed/video/x8abc12?autoplay=1', 'x8abc12'],
    ['https://geo.dailymotion.com/player.html?video=x8abc12', 'x8abc12'],
  ])('dailymotion %s', (url, id) => {
    expect(parseVideoUrl('dailymotion', url)).toEqual({ provider: 'dailymotion', videoId: id });
  });

  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('youtube %s', (url, id) => {
    expect(parseVideoUrl('youtube', url)?.videoId).toBe(id);
  });

  it('vimeo', () => {
    expect(parseVideoUrl('vimeo', 'https://vimeo.com/76979871')?.videoId).toBe('76979871');
  });

  it.each([
    '<iframe src="https://www.dailymotion.com/embed/video/x8abc12"></iframe>',
    'javascript:alert(1)',
    'https://evil.com/video/x8abc12',
    'https://www.dailymotion.com.evil.com/video/x8abc12',
    'https://www.youtube.com/watch?v=short',
    'not a url',
  ])('rejects %s', (input) => {
    expect(parseVideoUrl('dailymotion', input)).toBeNull();
    expect(parseVideoUrl('youtube', input)).toBeNull();
  });

  it('rejects provider mismatch', () => {
    expect(parseVideoUrl('vimeo', 'https://youtu.be/dQw4w9WgXcQ')).toBeNull();
  });

  it('builds embed URLs with autoplay off', () => {
    const url = embedUrl({ provider: 'dailymotion', videoId: 'x8abc12' }, { lang: 'pt-BR' });
    expect(url).toContain('/embed/video/x8abc12');
    expect(url).toContain('autoplay=0');
  });
});
