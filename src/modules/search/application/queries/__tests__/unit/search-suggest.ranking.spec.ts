import { escapeSearchPattern } from '../../search-suggest.ranking';

describe('search-suggest patterns', () => {
  it('keeps ordinary text and Bengali text unchanged', () => {
    expect(escapeSearchPattern('Aloe Vera')).toBe('Aloe Vera');
    expect(escapeSearchPattern('গাছ')).toBe('গাছ');
  });

  it('escapes SQL pattern metacharacters literally', () => {
    expect(escapeSearchPattern('50%_off\\sale')).toBe('50\\%\\_off\\\\sale');
  });
});
