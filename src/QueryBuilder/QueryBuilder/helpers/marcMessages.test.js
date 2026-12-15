import { createIntl } from 'react-intl';
import translations from '../../../../translations/ui-plugin-query-builder/en';

// react-intl is mocked globally for the component tests (messages render as their ids), so format the real
// English strings with the actual implementation.
const { createIntl: createRealIntl } = jest.requireActual('react-intl');

const PREFIX = 'ui-plugin-query-builder.marc';
const messages = Object.fromEntries(Object.entries(translations).map(([key, text]) => [`ui-plugin-query-builder.${key}`, text]));
const intl = (createRealIntl ?? createIntl)({ locale: 'en', messages });
const text = (id, values) => intl.formatMessage({ id: `${PREFIX}.${id}` }, values);

describe('MARC byte-position messages (English)', () => {
  it('tells a single position it needs 1 character and to use \\ for a blank', () => {
    expect(text('position.hint', { width: 1, range: '06' })).toBe('Position 06 needs 1 character (use \\ for a blank)');
  });

  it('tells a range how many characters it needs and to use \\ for each blank position', () => {
    expect(text('position.hint', { width: 3, range: '35-37' }))
      .toBe('Positions 35-37 need 3 characters (use \\ for each blank position)');
  });

  it('describes the contains / starts with length for a range', () => {
    expect(text('position.hintPattern', { width: 3, range: '35-37' }))
      .toBe('Positions 35-37 hold 3 characters (use \\ for each blank position)');
  });

  it('reminds to use \\ for blanks under a whole 006/007/008 value', () => {
    expect(text('blank.hint')).toBe('Use \\ for each blank position');
  });

  it('rejects # and spaces with "Use \\ for a blank"', () => {
    expect(text('validation.blank')).toBe('Use \\ for a blank');
  });

  it('names the start in the reversed-range error', () => {
    expect(text('validation.positionRange', { start: '08' })).toBe('Enter an end position after 08');
  });

  it('explains the Leader limit', () => {
    expect(text('validation.leaderPosition')).toBe('The leader is only stored for positions 00-22');
  });
});
