import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

const GAME_COLORS = [
  'deepBlue',
  'lightBlue',
  'black',
  'yellow',
  'green',
  'white',
  'purple',
  'gray',
  'lightOrange',
  'pink',
  'orange',
] as const;

function parseBlock(selector: RegExp): Record<string, string> {
  const block = css.match(selector);
  if (!block || !block[1]) {
    throw new Error('theme block not found in tokens.css');
  }
  const vars: Record<string, string> = {};
  const re = /--([a-zA-Z0-9-]+)\s*:\s*([^;]+);/g;
  let match = re.exec(block[1]);
  while (match !== null) {
    vars[match[1] as string] = (match[2] as string).trim();
    match = re.exec(block[1]);
  }
  return vars;
}

function parseHex(value: string): [number, number, number] | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(value);
  if (!match || !match[1]) {
    return null;
  }
  const numeric = Number.parseInt(match[1], 16);
  return [(numeric >> 16) & 255, (numeric >> 8) & 255, numeric & 255];
}

function relativeLuminance(color: [number, number, number]): number {
  const channel = (value: number): number => {
    const scaled = value / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
}

function contrast(foreground: string, background: string): number {
  const fg = parseHex(foreground);
  const bg = parseHex(background);
  if (!fg || !bg) {
    throw new Error(`unsupported color: ${foreground} / ${background}`);
  }
  const fgLum = relativeLuminance(fg);
  const bgLum = relativeLuminance(bg);
  const [high, low] = fgLum > bgLum ? [fgLum, bgLum] : [bgLum, fgLum];
  return (high + 0.05) / (low + 0.05);
}

const paper = parseBlock(/:root,\s*\[data-skin='paper'\]\s*\{([\s\S]*?)\}/);
const deep = parseBlock(/\[data-skin='deep'\]\s*\{([\s\S]*?)\}/);

describe('theme tokens', () => {
  it('defines all 11 game colors in both skins', () => {
    for (const skin of [paper, deep]) {
      for (const color of GAME_COLORS) {
        expect(skin[`gc-${color}`]).toBeTruthy();
      }
    }
  });

  it('keeps primary text readable in both skins', () => {
    for (const [name, vars] of [
      ['paper', paper],
      ['deep', deep],
    ] as const) {
      expect(contrast(vars.text as string, vars.bg as string), `${name} text/bg`).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(vars.text as string, vars.surface as string),
        `${name} text/surface`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(vars['card-name'] as string, vars.surface as string),
        `${name} card-name/surface`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps small-label ink readable in both skins', () => {
    for (const [name, vars] of [
      ['paper', paper],
      ['deep', deep],
    ] as const) {
      expect(contrast(vars['gold-ink'] as string, vars.surface as string), `${name} gold-ink/surface`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(vars['seal-ink'] as string, vars.surface as string), `${name} seal-ink/surface`).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(vars['gold-chip-text'] as string, vars['gold-chip-bg'] as string),
        `${name} chip text/bg`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps paper badge readable', () => {
    expect(
      contrast(paper['card-badge-text'] as string, paper.surface as string),
    ).toBeGreaterThanOrEqual(3);
  });

  it('keeps deep badge readable for every game color', () => {
    for (const color of GAME_COLORS) {
      expect(
        contrast(deep[`gc-${color}`] as string, deep.surface as string),
        `deep ${color}/surface`,
      ).toBeGreaterThanOrEqual(3);
    }
  });
});
