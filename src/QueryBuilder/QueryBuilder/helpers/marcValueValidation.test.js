import { OPERATORS } from '../../../constants/operators';
import { getMarcValueError, getMarcValueHint } from './marcValueValidation';

const exactLengthError = (width, range) => ({ id: 'ui-plugin-query-builder.marc.position.hint', values: { width, range } });
const patternLengthError = (width, range) => ({ id: 'ui-plugin-query-builder.marc.position.hintPattern', values: { width, range } });
const WHOLE_HINT = { id: 'ui-plugin-query-builder.marc.blank.hint' };
// A blank error reads like any other, but is shown without waiting for the user to leave the box.
const atOnce = (hint) => ({ ...hint, isImmediate: true });

describe('getMarcValueError', () => {
  describe('which fields are checked', () => {
    it.each([
      'marc_245_a',
      'marc_245',
      'marc_245_ind1_0',
      'marc_001',
      'marc_005',
      'marc_009',
      'title',
    ])('does not check %s: a space or # there is just a character', (fieldName) => {
      expect(getMarcValueError({ fieldName, operator: OPERATORS.EQUAL, value: 'a #b' })).toBeNull();
    });

    it.each([
      ['a Leader position', 'marc_ldr_p06', OPERATORS.EQUAL, exactLengthError(1, '06')],
      ['a 006 position', 'marc_006_p00', OPERATORS.EQUAL, exactLengthError(1, '00')],
      ['a 007 range', 'marc_007_p00_01', OPERATORS.CONTAINS, patternLengthError(2, '00-01')],
      ['a 008 position', 'marc_008_p06', OPERATORS.IN, exactLengthError(1, '06')],
      ['a whole 006', 'marc_006', OPERATORS.CONTAINS, WHOLE_HINT],
      ['a whole 007', 'marc_007', OPERATORS.EQUAL, WHOLE_HINT],
      ['a whole 008', 'marc_008', OPERATORS.STARTS_WITH, WHOLE_HINT],
    ])('rejects # in %s with its hint text', (_label, fieldName, operator, hint) => {
      expect(getMarcValueError({ fieldName, operator, value: '#' })).toEqual(atOnce(hint));
    });

    it('applies the same rule through a composite source prefix', () => {
      expect(getMarcValueError({ fieldName: 'marc_bib.marc_008', operator: OPERATORS.CONTAINS, value: '1985#' })).toEqual(atOnce(WHOLE_HINT));
    });
  });

  describe('blank characters', () => {
    it.each([
      ['a #', 'e#g'],
      ['a space', 'e g'],
      ['a leading space', ' eg'],
      ['a trailing space', 'eg '],
      ['a tab', 'e\tg'],
    ])('rejects %s in a whole 008 value', (_label, value) => {
      expect(getMarcValueError({ fieldName: 'marc_008', operator: OPERATORS.CONTAINS, value })).toEqual(atOnce(WHOLE_HINT));
    });

    it('accepts \\ for a blank', () => {
      expect(getMarcValueError({ fieldName: 'marc_008', operator: OPERATORS.CONTAINS, value: '1985\\\\\\\\nyu' })).toBeNull();
      expect(getMarcValueError({ fieldName: 'marc_008_p35_37', operator: OPERATORS.EQUAL, value: 'e\\g' })).toBeNull();
    });

    it('flags a value with both a blank and a length problem at once', () => {
      expect(getMarcValueError({ fieldName: 'marc_008_p35_37', operator: OPERATORS.EQUAL, value: '# ' })).toEqual(atOnce(exactLengthError(3, '35-37')));
    });

    it('rejects a # or space in any one value of an in list, and ignores the spaces around the commas', () => {
      const fieldName = 'marc_008_p35_37';

      expect(getMarcValueError({ fieldName, operator: OPERATORS.IN, value: 'eng, e#g' })).toEqual(atOnce(exactLengthError(3, '35-37')));
      expect(getMarcValueError({ fieldName, operator: OPERATORS.IN, value: 'eng, e g' })).toEqual(atOnce(exactLengthError(3, '35-37')));
      expect(getMarcValueError({ fieldName, operator: OPERATORS.IN, value: 'eng, e\\g' })).toBeNull();
    });

    it('does not treat the spaces around a comma in a 006/007/008 in list as blanks', () => {
      expect(getMarcValueError({ fieldName: 'marc_ldr_p06', operator: OPERATORS.NOT_IN, value: 'a , b' })).toBeNull();
    });

    it('checks every item of an in list that arrives as an array (a reopened saved query)', () => {
      expect(getMarcValueError({ fieldName: 'marc_008_p35_37', operator: OPERATORS.IN, value: ['eng', 'e#g'] })).toEqual(atOnce(exactLengthError(3, '35-37')));
      expect(getMarcValueError({ fieldName: 'marc_008_p35_37', operator: OPERATORS.IN, value: ['eng', 'e\\g'] })).toBeNull();
    });

    it('does not split an equals value on a comma', () => {
      expect(getMarcValueError({ fieldName: 'marc_008_p35_37', operator: OPERATORS.EQUAL, value: 'a,b' })).toBeNull();
    });
  });

  describe('length of a position value', () => {
    it.each([
      [OPERATORS.EQUAL],
      [OPERATORS.NOT_EQUAL],
    ])('needs exactly the range width for %s', (operator) => {
      const fieldName = 'marc_008_p35_37';

      expect(getMarcValueError({ fieldName, operator, value: 'ab' })).toEqual(exactLengthError(3, '35-37'));
      expect(getMarcValueError({ fieldName, operator, value: 'abcd' })).toEqual(exactLengthError(3, '35-37'));
      expect(getMarcValueError({ fieldName, operator, value: 'abc' })).toBeNull();
    });

    it.each([
      [OPERATORS.IN],
      [OPERATORS.NOT_IN],
    ])('needs every %s value to be exactly the range width', (operator) => {
      const fieldName = 'marc_008_p35_37';

      expect(getMarcValueError({ fieldName, operator, value: 'eng,x' })).toEqual(exactLengthError(3, '35-37'));
      expect(getMarcValueError({ fieldName, operator, value: 'x,eng' })).toEqual(exactLengthError(3, '35-37'));
      expect(getMarcValueError({ fieldName, operator, value: 'eng,abc' })).toBeNull();
      expect(getMarcValueError({ fieldName, operator, value: ['eng', 'x'] })).toEqual(exactLengthError(3, '35-37'));
    });

    it('needs exactly one character for a single position', () => {
      expect(getMarcValueError({ fieldName: 'marc_008_p06', operator: OPERATORS.EQUAL, value: 'ab' })).toEqual(exactLengthError(1, '06'));
      expect(getMarcValueError({ fieldName: 'marc_008_p06', operator: OPERATORS.EQUAL, value: 'a' })).toBeNull();
      expect(getMarcValueError({ fieldName: 'marc_008_p06', operator: OPERATORS.EQUAL, value: '\\' })).toBeNull();
    });

    it('counts a Leader position the same way', () => {
      expect(getMarcValueError({ fieldName: 'marc_ldr_p05_07', operator: OPERATORS.EQUAL, value: 'a' })).toEqual(exactLengthError(3, '05-07'));
      expect(getMarcValueError({ fieldName: 'marc_ldr_p05_07', operator: OPERATORS.EQUAL, value: 'a\\b' })).toBeNull();
    });

    it.each([
      [OPERATORS.CONTAINS],
      [OPERATORS.STARTS_WITH],
    ])('allows 1 up to the range width for %s on a range', (operator) => {
      const fieldName = 'marc_008_p35_37';

      expect(getMarcValueError({ fieldName, operator, value: 'e' })).toBeNull();
      expect(getMarcValueError({ fieldName, operator, value: 'en' })).toBeNull();
      expect(getMarcValueError({ fieldName, operator, value: 'eng' })).toBeNull();
      expect(getMarcValueError({ fieldName, operator, value: 'engl' })).toEqual(patternLengthError(3, '35-37'));
    });

    it('does not check the value of an is-empty condition', () => {
      expect(getMarcValueError({ fieldName: 'marc_008_p35_37', operator: OPERATORS.EMPTY, value: true })).toBeNull();
      expect(getMarcValueError({ fieldName: 'marc_008_p35_37', operator: OPERATORS.EMPTY, value: 'a #' })).toBeNull();
    });

    it.each([
      [''],
      [undefined],
      [null],
      [[]],
    ])('reports nothing while no value has been entered (%p)', (value) => {
      expect(getMarcValueError({ fieldName: 'marc_008_p35_37', operator: OPERATORS.EQUAL, value })).toBeNull();
    });

    it('checks only blanks, not length, for a whole 006/007/008 value', () => {
      expect(getMarcValueError({ fieldName: 'marc_008', operator: OPERATORS.EQUAL, value: 'x' })).toBeNull();
      expect(getMarcValueError({ fieldName: 'marc_008', operator: OPERATORS.CONTAINS, value: 'a'.repeat(60) })).toBeNull();
    });
  });
});

describe('getMarcValueHint', () => {
  it('describes the exact width for a position with an exact-match operator', () => {
    expect(getMarcValueHint({ fieldName: 'marc_008_p35_37', operator: OPERATORS.EQUAL }))
      .toEqual({ id: 'ui-plugin-query-builder.marc.position.hint', values: { width: 3, range: '35-37' } });
    expect(getMarcValueHint({ fieldName: 'marc_ldr_p06', operator: OPERATORS.IN }))
      .toEqual({ id: 'ui-plugin-query-builder.marc.position.hint', values: { width: 1, range: '06' } });
  });

  it('describes the 1-to-width rule for a range with contains / starts with', () => {
    expect(getMarcValueHint({ fieldName: 'marc_008_p35_37', operator: OPERATORS.CONTAINS }))
      .toEqual({ id: 'ui-plugin-query-builder.marc.position.hintPattern', values: { width: 3, range: '35-37' } });
    expect(getMarcValueHint({ fieldName: 'marc_008_p35_37', operator: OPERATORS.STARTS_WITH }))
      .toEqual({ id: 'ui-plugin-query-builder.marc.position.hintPattern', values: { width: 3, range: '35-37' } });
  });

  it.each([
    ['marc_006'],
    ['marc_007'],
    ['marc_008'],
    ['marc_bib.marc_008'],
  ])('only reminds to use \\ for blanks for the whole value of %s', (fieldName) => {
    expect(getMarcValueHint({ fieldName, operator: OPERATORS.CONTAINS }))
      .toEqual({ id: 'ui-plugin-query-builder.marc.blank.hint' });
  });

  it.each([
    ['marc_001'],
    ['marc_005'],
    ['marc_009'],
    ['marc_245'],
    ['marc_245_a'],
    ['marc_245_ind1'],
    ['title'],
    [''],
  ])('has no hint for %p', (fieldName) => {
    expect(getMarcValueHint({ fieldName, operator: OPERATORS.EQUAL })).toBeNull();
  });
});
