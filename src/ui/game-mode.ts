import { BASE_RULES, type GameRules, type StealMode } from '../core/cards';

export const EXTRA_RULES: GameRules = {
  extraSalt: true,
  extraPepper: true,
  stealMode: 'veil',
};

export function readExtraMode(search: string, hash = ''): boolean {
  try {
    const params = new URLSearchParams(search);
    const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
    const hashParams = new URLSearchParams(hashQuery);
    return params.get('extra') === '1' || hashParams.get('extra') === '1';
  } catch (error) {
    return false;
  }
}

export function rulesForMode(extra: boolean): GameRules {
  return extra ? EXTRA_RULES : BASE_RULES;
}

export function readStealMode(search: string, hash = ''): StealMode | null {
  try {
    const params = new URLSearchParams(search);
    const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
    const hashParams = new URLSearchParams(hashQuery);
    const value = params.get('steal') ?? hashParams.get('steal');
    return value === 'veil' || value === 'open' || value === 'random' ? value : null;
  } catch (error) {
    return null;
  }
}
