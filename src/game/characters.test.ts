import { describe, expect, it } from 'vitest';
import { validateName } from './characters';

describe('есім тексеру', () => {
  it('бос және тек бос орыннан тұратын есім қабылданбайды', () => {
    expect(validateName('')).toBeNull();
    expect(validateName('    ')).toBeNull();
    expect(validateName('А')).toBeNull();
  });
  it('қазақша әріптер мен лақап аттар қолдау табады', () => {
    expect(validateName('Әлішер')).toBe('Әлішер');
    expect(validateName('  Қуаныш   Ұлы ')).toBe('Қуаныш Ұлы');
    expect(validateName('ҒҮҢӨҺІ')).toBe('ҒҮҢӨҺІ');
    expect(validateName('xX_Pro_Xx')).toBe('xX_Pro_Xx');
  });
  it('24 таңбадан ұзын есім қабылданбайды', () => {
    expect(validateName('а'.repeat(24))).not.toBeNull();
    expect(validateName('а'.repeat(25))).toBeNull();
  });
  it('HTML мәтін ретінде сақталады (React оны escape етеді)', () => {
    expect(validateName('<b>hi</b>')).toBe('<b>hi</b>');
  });
});
