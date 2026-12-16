import {
  assembleMarcFieldName,
  parseMarcFieldName,
  isMarcFieldName,
  isMarcIndicatorTarget,
  getMarcColumnLabel,
  isControlFieldTag,
  findMarcPlaceholder,
  getMarcSourcePrefix,
  MARC_TARGETS,
  isMarcPositionTarget,
  getMarcPositionWidth,
  getMarcPositionRangeLabel,
  isLeaderTag,
  isPositionEligibleTag,
  isSamePositionField,
} from './marcFields';

describe('marcFields helpers', () => {
  describe('parseMarcFieldName', () => {
    it('parses a tag-only field', () => {
      expect(parseMarcFieldName('marc_245')).toMatchObject({
        sourcePrefix: '', tag: '245', target: MARC_TARGETS.TAG, subfield: null, ind1: null, ind2: null,
      });
    });

    it('parses a subfield field', () => {
      expect(parseMarcFieldName('marc_245_a')).toMatchObject({
        sourcePrefix: '', tag: '245', target: MARC_TARGETS.SUBFIELD, subfield: 'a', ind1: null, ind2: null,
      });
    });

    it('parses an indicator-only (target) field', () => {
      expect(parseMarcFieldName('marc_245_ind1')).toMatchObject({ target: MARC_TARGETS.IND1, ind1: null, ind2: null });
      expect(parseMarcFieldName('marc_245_ind2')).toMatchObject({ target: MARC_TARGETS.IND2, ind1: null, ind2: null });
    });

    it('parses a one-indicator constrained subfield', () => {
      expect(parseMarcFieldName('marc_245_ind1_7_a')).toMatchObject({
        target: MARC_TARGETS.SUBFIELD, subfield: 'a', ind1: '7', ind2: null,
      });
      expect(parseMarcFieldName('marc_245_ind2_blank_a')).toMatchObject({
        target: MARC_TARGETS.SUBFIELD, subfield: 'a', ind1: null, ind2: 'blank',
      });
    });

    it('parses a dual-indicator constrained subfield', () => {
      expect(parseMarcFieldName('marc_245_ind1_1_ind2_2_a')).toMatchObject({
        target: MARC_TARGETS.SUBFIELD, subfield: 'a', ind1: '1', ind2: '2',
      });
    });

    it('parses a constrained indicator target (both orderings)', () => {
      expect(parseMarcFieldName('marc_245_ind1_1_ind2')).toMatchObject({ target: MARC_TARGETS.IND2, ind1: '1', ind2: null });
      expect(parseMarcFieldName('marc_245_ind2_0_ind1')).toMatchObject({ target: MARC_TARGETS.IND1, ind1: null, ind2: '0' });
    });

    it('parses a whole-field indicator constraint with no subfield (target is the tag)', () => {
      expect(parseMarcFieldName('marc_245_ind1_0')).toMatchObject({
        sourcePrefix: '', tag: '245', target: MARC_TARGETS.TAG, subfield: null, ind1: '0', ind2: null,
      });
      expect(parseMarcFieldName('marc_245_ind2_1')).toMatchObject({ target: MARC_TARGETS.TAG, ind1: null, ind2: '1' });
      expect(parseMarcFieldName('marc_245_ind1_blank')).toMatchObject({ target: MARC_TARGETS.TAG, ind1: 'blank', ind2: null });
      expect(parseMarcFieldName('marc_245_ind1_1_ind2_2')).toMatchObject({ target: MARC_TARGETS.TAG, ind1: '1', ind2: '2' });
    });

    it('captures a composite source prefix', () => {
      expect(parseMarcFieldName('marc_bib.marc_245_a')).toMatchObject({ sourcePrefix: 'marc_bib.', tag: '245', subfield: 'a' });
    });

    it.each([
      ['not a marc field', 'instance.title'],
      ['two-digit tag', 'marc_24'],
      ['same constrained + target indicator', 'marc_245_ind1_1_ind1'],
      ['control-field tag with a subfield', 'marc_008_a'],
      ['control-field tag with an indicator', 'marc_008_ind1'],
      ['control-field tag with an indicator constraint', 'marc_008_ind1_0'],
      ['control-field tag with dual indicator constraints', 'marc_008_ind1_1_ind2_2'],
      ['empty string', ''],
      ['null', null],
    ])('returns null for %s', (_desc, input) => {
      expect(parseMarcFieldName(input)).toBeNull();
    });

    it.each([
      ['marc_008_p06', { tag: '008', target: MARC_TARGETS.POSITION, position: 6, endPosition: 6 }],
      ['marc_008_p35_37', { tag: '008', target: MARC_TARGETS.POSITION, position: 35, endPosition: 37 }],
      ['marc_006_p00', { tag: '006', target: MARC_TARGETS.POSITION, position: 0, endPosition: 0 }],
      ['MARC_LDR_P06', { tag: 'ldr', target: MARC_TARGETS.POSITION, position: 6, endPosition: 6 }],
      ['marc_ldr_p00_04', { tag: 'ldr', target: MARC_TARGETS.POSITION, position: 0, endPosition: 4 }],
      ['marc_008_p45', { tag: '008', target: MARC_TARGETS.POSITION, position: 45, endPosition: 45 }],
      ['marc_ldr_p23', { tag: 'ldr', target: MARC_TARGETS.POSITION, position: 23, endPosition: 23 }],
      ['marc_bib.marc_ldr_p00_04', { sourcePrefix: 'marc_bib.', tag: 'ldr', target: MARC_TARGETS.POSITION, position: 0, endPosition: 4 }],
      ['marc_008_p99', { tag: '008', target: MARC_TARGETS.POSITION, position: 99, endPosition: 99 }],
      ['marc_ldr_p99', { tag: 'ldr', target: MARC_TARGETS.POSITION, position: 99, endPosition: 99 }],
    ])('parses %s', (name, expected) => {
      expect(parseMarcFieldName(name)).toMatchObject(expected);
    });

    it.each([
      'marc_008_p6',
      'marc_008_p10_05',
      'marc_008_p06_06',
      'marc_245_p06',
      'marc_ldr',
      'marc_ldr_a',
      'marc_ldr_ind1',
    ])('rejects %s', (name) => {
      expect(parseMarcFieldName(name)).toBeNull();
    });
  });

  describe('assembleMarcFieldName', () => {
    it.each([
      ['tag only', { tag: '245', target: MARC_TARGETS.TAG }, 'marc_245'],
      ['subfield', { tag: '245', target: MARC_TARGETS.SUBFIELD, subfield: 'a' }, 'marc_245_a'],
      ['dual constrained subfield', { tag: '245', target: MARC_TARGETS.SUBFIELD, subfield: 'a', ind1: '1', ind2: '2' }, 'marc_245_ind1_1_ind2_2_a'],
      ['ind2-only constrained subfield', { tag: '245', target: MARC_TARGETS.SUBFIELD, subfield: 'a', ind2: '2' }, 'marc_245_ind2_2_a'],
      ['blank constraint', { tag: '245', target: MARC_TARGETS.SUBFIELD, subfield: 'a', ind1: 'blank' }, 'marc_245_ind1_blank_a'],
      ['indicator target, no constraint', { tag: '245', target: MARC_TARGETS.IND1 }, 'marc_245_ind1'],
      ['indicator target ind1 with ind2 constraint', { tag: '245', target: MARC_TARGETS.IND1, ind2: '0' }, 'marc_245_ind2_0_ind1'],
      ['indicator target ind2 with ind1 constraint', { tag: '245', target: MARC_TARGETS.IND2, ind1: '1' }, 'marc_245_ind1_1_ind2'],
      ['indicator target ind2, no constraint', { tag: '245', target: MARC_TARGETS.IND2 }, 'marc_245_ind2'],
      ['whole field, ind1 constraint', { tag: '245', target: MARC_TARGETS.TAG, ind1: '0' }, 'marc_245_ind1_0'],
      ['whole field, ind2 constraint', { tag: '245', target: MARC_TARGETS.TAG, ind2: '1' }, 'marc_245_ind2_1'],
      ['whole field, both indicators', { tag: '245', target: MARC_TARGETS.TAG, ind1: '1', ind2: '2' }, 'marc_245_ind1_1_ind2_2'],
      ['whole field, blank indicator', { tag: '245', target: MARC_TARGETS.TAG, ind1: 'blank' }, 'marc_245_ind1_blank'],
      // Control field: stale subfield/indicator state is ignored — only the bare tag is emitted.
      ['control tag ignores stale indicator', { tag: '008', target: MARC_TARGETS.TAG, ind1: '0' }, 'marc_008'],
      ['control tag ignores stale subfield', { tag: '008', target: MARC_TARGETS.SUBFIELD, subfield: 'a' }, 'marc_008'],
      ['composite prefix', { sourcePrefix: 'marc_bib.', tag: '245', target: MARC_TARGETS.SUBFIELD, subfield: 'a' }, 'marc_bib.marc_245_a'],
    ])('assembles %s', (_desc, parts, expected) => {
      expect(assembleMarcFieldName(parts)).toBe(expected);
    });

    it.each([
      ['bad tag', { tag: '24', target: MARC_TARGETS.SUBFIELD, subfield: 'a' }],
      ['subfield target without subfield', { tag: '245', target: MARC_TARGETS.SUBFIELD }],
      ['invalid ind1', { tag: '245', target: MARC_TARGETS.SUBFIELD, subfield: 'a', ind1: '#' }],
      ['invalid ind2 on whole field', { tag: '245', target: MARC_TARGETS.TAG, ind2: '!' }],
      ['unknown target', { tag: '245', target: 'bogus' }],
      ['no tag', { target: MARC_TARGETS.TAG }],
      ['called with no arguments', undefined],
    ])('returns null for %s', (_desc, parts) => {
      expect(assembleMarcFieldName(parts)).toBeNull();
    });

    it.each([
      [{ tag: '008', target: MARC_TARGETS.POSITION, position: 6 }, 'marc_008_p06'],
      [{ tag: '008', target: MARC_TARGETS.POSITION, position: 35, endPosition: 37 }, 'marc_008_p35_37'],
      [{ tag: 'ldr', target: MARC_TARGETS.POSITION, position: 0, endPosition: 4 }, 'marc_ldr_p00_04'],
      [{ sourcePrefix: 'marc_bib.', tag: 'ldr', target: MARC_TARGETS.POSITION, position: 6 }, 'marc_bib.marc_ldr_p06'],
      [{ tag: 'ldr', target: MARC_TARGETS.POSITION, position: 22 }, 'marc_ldr_p22'],
      [{ tag: '008', target: MARC_TARGETS.POSITION, position: 23 }, 'marc_008_p23'],
    ])('assembles %o into %s', (state, expected) => {
      expect(assembleMarcFieldName(state)).toBe(expected);
    });

    it.each([
      { tag: '245', target: MARC_TARGETS.POSITION, position: 6 },
      { tag: '008', target: MARC_TARGETS.POSITION, position: 100 },
      { tag: '008', target: MARC_TARGETS.POSITION, position: 6, endPosition: 6 },
      { tag: '008', target: MARC_TARGETS.POSITION, position: 10, endPosition: 5 },
      { tag: '00', target: MARC_TARGETS.POSITION, position: 6 },
      { tag: '00a', target: MARC_TARGETS.POSITION, position: 6 },
      { tag: 'ldr', target: MARC_TARGETS.POSITION, position: 23 },
      { tag: 'ldr', target: MARC_TARGETS.POSITION, position: 20, endPosition: 23 },
    ])('refuses to assemble %o', (state) => {
      expect(assembleMarcFieldName(state)).toBeNull();
    });
  });

  describe('round-trips (parse -> assemble)', () => {
    it.each([
      'marc_245',
      'marc_245_a',
      'marc_245_ind1_7_a',
      'marc_245_ind1_1_ind2_2_a',
      'marc_245_ind1_blank_a',
      'marc_245_ind1',
      'marc_245_ind1_1_ind2',
      'marc_245_ind2_0_ind1',
      'marc_245_ind1_0',
      'marc_245_ind1_blank',
      'marc_245_ind1_1_ind2_2',
      'marc_245_ind1_f_a',
      'marc_999_ind1_f_ind2_f',
      'marc_bib.marc_245_ind1_1_ind2_2_a',
    ])('%s survives a parse/assemble round-trip', (name) => {
      expect(assembleMarcFieldName(parseMarcFieldName(name))).toBe(name);
    });
  });

  describe('isMarcFieldName', () => {
    it('is true for a marc field and false otherwise', () => {
      expect(isMarcFieldName('marc_245_a')).toBe(true);
      expect(isMarcFieldName('marc_bib.marc_245_ind1_1_ind2_2_a')).toBe(true);
      expect(isMarcFieldName('instance.title')).toBe(false);
    });
  });

  describe('isMarcIndicatorTarget', () => {
    it('is true when an indicator is the target (either slot), false for subfield/tag/non-marc', () => {
      expect(isMarcIndicatorTarget('marc_245_ind1')).toBe(true);
      expect(isMarcIndicatorTarget('marc_245_ind1_1_ind2')).toBe(true);
      expect(isMarcIndicatorTarget('marc_245_a')).toBe(false);
      expect(isMarcIndicatorTarget('marc_245')).toBe(false);
      // Whole-field indicator constraint: the tag is the target, not the indicator.
      expect(isMarcIndicatorTarget('marc_245_ind1_0')).toBe(false);
      expect(isMarcIndicatorTarget('marc_245_ind1_1_ind2_2')).toBe(false);
      expect(isMarcIndicatorTarget('instance.title')).toBe(false);
    });
  });

  describe('getMarcColumnLabel', () => {
    it.each([
      ['marc_245', 'MARC 245'],
      ['marc_245_a', 'MARC 245$a'],
      ['marc_245_ind1_0', 'MARC 245 ind1=0'],
      ['marc_245_ind1_1_a', 'MARC 245 ind1=1 $a'],
      ['marc_245_ind1_1_ind2_2', 'MARC 245 ind1=1 ind2=2'],
      ['marc_245_ind1', 'MARC 245 ind1'],
      ['marc_bib.marc_245_a', 'MARC 245$a'],
      ['marc_008_p06', 'MARC 008/06'],
      ['marc_008_p35_37', 'MARC 008/35-37'],
      ['marc_ldr_p06', 'MARC LDR/06'],
      ['marc_ldr_p00_04', 'MARC LDR/00-04'],
    ])('labels %s as "%s"', (name, label) => {
      expect(getMarcColumnLabel(name)).toBe(label);
    });

    it('returns the raw name for a non-MARC field', () => {
      expect(getMarcColumnLabel('instance.title')).toBe('instance.title');
    });
  });

  describe('isControlFieldTag', () => {
    it.each(['001', '005', '008', '009'])('%s is a control field', (tag) => {
      expect(isControlFieldTag(tag)).toBe(true);
    });

    it.each(['010', '100', '245', '999'])('%s is a data field', (tag) => {
      expect(isControlFieldTag(tag)).toBe(false);
    });
  });

  describe('detection', () => {
    const marcColumn = { name: 'marc', dataType: { dataType: 'marcType' } };
    const stringColumn = { name: 'title', dataType: { dataType: 'stringType' } };

    it('finds the marc placeholder column', () => {
      expect(findMarcPlaceholder([stringColumn, marcColumn])).toBe(marcColumn);
      expect(findMarcPlaceholder([stringColumn])).toBeNull();
    });

    it('derives the source prefix from the placeholder name', () => {
      expect(getMarcSourcePrefix('marc')).toBe('');
      expect(getMarcSourcePrefix('marc_bib.marc')).toBe('marc_bib.');
    });
  });

  describe('isMarcPositionTarget', () => {
    it('is true for position fields, false otherwise', () => {
      expect(isMarcPositionTarget('marc_008_p35_37')).toBe(true);
      expect(isMarcPositionTarget('marc_245_a')).toBe(false);
      expect(isMarcPositionTarget('')).toBe(false);
    });
  });

  describe('getMarcPositionWidth', () => {
    it('returns the width of a position field, or null for non-position', () => {
      expect(getMarcPositionWidth('marc_008_p06')).toBe(1);
      expect(getMarcPositionWidth('marc_008_p35_37')).toBe(3);
      expect(getMarcPositionWidth('marc_245_a')).toBeNull();
    });
  });

  describe('getMarcPositionRangeLabel', () => {
    it('returns the range label for a position field, or null for non-position', () => {
      expect(getMarcPositionRangeLabel('marc_008_p06')).toBe('06');
      expect(getMarcPositionRangeLabel('marc_008_p35_37')).toBe('35-37');
      expect(getMarcPositionRangeLabel('marc_245_a')).toBeNull();
    });
  });

  describe('isLeaderTag', () => {
    it('matches ldr case-insensitively, trimmed', () => {
      expect(isLeaderTag('ldr')).toBe(true);
      expect(isLeaderTag('LDR')).toBe(true);
      expect(isLeaderTag(' Ldr ')).toBe(true);
      expect(isLeaderTag('008')).toBe(false);
      expect(isLeaderTag('')).toBe(false);
    });
  });

  describe('isPositionEligibleTag', () => {
    it('accepts exactly 006, 007, 008, and ldr', () => {
      expect(isPositionEligibleTag('006')).toBe(true);
      expect(isPositionEligibleTag('007')).toBe(true);
      expect(isPositionEligibleTag('008')).toBe(true);
      expect(isPositionEligibleTag('LDR')).toBe(true);
    });

    it('rejects other control-field-shaped tags, including 000', () => {
      expect(isPositionEligibleTag('000')).toBe(false);
      expect(isPositionEligibleTag('001')).toBe(false);
      expect(isPositionEligibleTag('009')).toBe(false);
      expect(isPositionEligibleTag('245')).toBe(false);
    });
  });

  describe('isSamePositionField', () => {
    it('is true for a width change on the same tag', () => {
      expect(isSamePositionField('marc_008_p06_08', 'marc_008_p06')).toBe(true);
      expect(isSamePositionField('marc_ldr_p06', 'marc_ldr_p06_08')).toBe(true);
    });

    it('is false across a different tag, or when either side is not a position field', () => {
      expect(isSamePositionField('marc_007_p06', 'marc_008_p06')).toBe(false);
      expect(isSamePositionField('marc_008_p06', 'marc_008')).toBe(false);
      expect(isSamePositionField('marc_008', 'marc_008_p06')).toBe(false);
    });
  });
});
