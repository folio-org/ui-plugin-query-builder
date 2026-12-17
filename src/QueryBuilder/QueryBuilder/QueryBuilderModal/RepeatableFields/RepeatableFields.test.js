import { useState } from 'react';
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Intl from '../../../../../test/jest/__mock__/intlProvider.mock';
import { RootContext } from '../../../../context/RootContext';
import {
  getMemoizedValues,
  applyMarcFieldChange,
  enterMarcFieldMode,
  RepeatableFields,
} from './RepeatableFields';
import { attachRowIds, sourceTemplate, getFieldOptions } from '../../helpers/selectOptions';
import { COLUMN_KEYS } from '../../../../constants/columnKeys';
import { OPERATORS } from '../../../../constants/operators';
import { MARC_DATA_TYPE, MARC_VALUE_DATA_TYPE } from '../../helpers/marcFields';

jest.mock('../../../../hooks/useTenantTimezone', () => jest.fn(() => ({ tenantTimezone: 'UTC' })));

afterEach(cleanup);

const marcIntl = { formatMessage: ({ id }) => id };

const makeRow = (operatorCurrent = '') => ({
  [COLUMN_KEYS.FIELD]: { options: [], current: '', dataType: undefined },
  [COLUMN_KEYS.OPERATOR]: { options: [], current: operatorCurrent },
  [COLUMN_KEYS.VALUE]: { current: '' },
});

// Operator option values, minus the leading placeholder ('').
const operatorValues = (row) => row[COLUMN_KEYS.OPERATOR].options.map((option) => option.value).filter(Boolean);

describe('getMemoizedValues', () => {
  it('uses cached options when they exist', () => {
    const currentOptions = [{ value: 'available', label: 'Available' }];
    const getDataOptions = jest.fn();

    expect(getMemoizedValues({
      currentOptions,
      rowField: 'status',
      getDataOptions,
    })).toEqual(currentOptions);

    expect(getDataOptions).not.toHaveBeenCalled();
  });

  it('uses fetched options when cached options are missing', () => {
    const fetchedOptions = [{ value: 'available', label: 'Available' }];
    const getDataOptions = jest.fn(() => fetchedOptions);

    expect(getMemoizedValues({
      currentOptions: undefined,
      rowField: 'status',
      getDataOptions,
    })).toEqual(fetchedOptions);

    expect(getDataOptions).toHaveBeenCalledWith('status');
  });
});

describe('applyMarcFieldChange', () => {
  it('sets the MARC field and the subfield (free-text) operator set for a subfield field name', () => {
    const result = applyMarcFieldChange({ item: makeRow(), name: 'marc_245_a', intl: marcIntl });

    expect(result[COLUMN_KEYS.FIELD].current).toBe('marc_245_a');
    expect(result[COLUMN_KEYS.FIELD].isMarc).toBe(true);
    expect(result[COLUMN_KEYS.FIELD].dataType).toBe('stringType');
    expect(operatorValues(result)).toEqual([
      OPERATORS.EQUAL,
      OPERATORS.NOT_EQUAL,
      OPERATORS.CONTAINS,
      OPERATORS.STARTS_WITH,
      OPERATORS.EMPTY,
    ]);
  });

  it('uses the restricted indicator operator set for an indicator-target field name', () => {
    const result = applyMarcFieldChange({ item: makeRow(), name: 'marc_245_ind1', intl: marcIntl });

    expect(operatorValues(result)).toEqual([OPERATORS.EQUAL, OPERATORS.NOT_EQUAL, OPERATORS.IN, OPERATORS.NOT_IN]);
    expect(operatorValues(result)).not.toContain(OPERATORS.CONTAINS);
    expect(operatorValues(result)).not.toContain(OPERATORS.EMPTY);
  });

  it('clears an operator that is not valid for the new target type', () => {
    const result = applyMarcFieldChange({
      item: makeRow(OPERATORS.CONTAINS),
      name: 'marc_245_ind1',
      intl: marcIntl,
    });

    expect(result[COLUMN_KEYS.OPERATOR].current).toBe('');
  });

  it('keeps an operator that is still valid for the new target type', () => {
    const result = applyMarcFieldChange({
      item: makeRow(OPERATORS.EQUAL),
      name: 'marc_245_ind1',
      intl: marcIntl,
    });

    expect(result[COLUMN_KEYS.OPERATOR].current).toBe(OPERATORS.EQUAL);
  });

  it('leaves the MARC value free-text (no options)', () => {
    const result = applyMarcFieldChange({ item: makeRow(), name: 'marc_245_a', intl: marcIntl });

    expect(result[COLUMN_KEYS.VALUE].options).toBeUndefined();
  });

  it('clears the value when the field name changes', () => {
    const item = {
      ...makeRow(),
      [COLUMN_KEYS.FIELD]: { options: [], current: 'marc_245', dataType: 'stringType' },
      [COLUMN_KEYS.VALUE]: { current: 'Shakespeare' },
    };
    const result = applyMarcFieldChange({ item, name: 'marc_245_a', intl: marcIntl });

    expect(result[COLUMN_KEYS.VALUE].current).toBe('');
  });

  it('keeps the value when the field name is unchanged (no-op change)', () => {
    const item = {
      ...makeRow(),
      [COLUMN_KEYS.FIELD]: { options: [], current: 'marc_245_a', dataType: 'stringType' },
      [COLUMN_KEYS.VALUE]: { current: 'Shakespeare' },
    };
    const result = applyMarcFieldChange({ item, name: 'marc_245_a', intl: marcIntl });

    expect(result[COLUMN_KEYS.VALUE].current).toBe('Shakespeare');
  });

  it('keeps Value when a position field widens/narrows on the same tag and the operator stays valid', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_008_p06', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: OPERATORS.IN },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    const result = applyMarcFieldChange({ item, name: 'marc_008_p06_08', intl: marcIntl });

    expect(result[COLUMN_KEYS.VALUE].current).toBe('a');
  });

  it('still resets Value on a genuine field switch even between two position fields', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_008_p06', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: OPERATORS.IN },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    const result = applyMarcFieldChange({ item, name: 'marc_007_p06', intl: marcIntl });

    expect(result[COLUMN_KEYS.VALUE].current).toBe('');
  });

  it.each([
    ['between positions', 'marc_008_p06', 'marc_007_p06', OPERATORS.EQUAL],
    ['between whole control fields', 'marc_008', 'marc_007', OPERATORS.CONTAINS],
    ['between data fields', 'marc_245_a', 'marc_246_a', OPERATORS.EQUAL],
    ['to the Leader', 'marc_008_p06', 'marc_ldr_p06', OPERATORS.EQUAL],
  ])('resets the Operator on a Tag change %s, even when the new field offers it', (_case, from, to, operator) => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: from, isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: operator },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    const result = applyMarcFieldChange({ item, name: to, intl: marcIntl });

    expect(result[COLUMN_KEYS.OPERATOR].current).toBe('');
    expect(result[COLUMN_KEYS.VALUE].current).toBe('');
  });

  it('resets the Operator when the new Tag arrives after the blank names of a half-typed one', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_008_p06', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: OPERATORS.EQUAL },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    const halfTyped = applyMarcFieldChange({ item, name: '', intl: marcIntl });
    const result = applyMarcFieldChange({ item: halfTyped, name: 'marc_007', intl: marcIntl });

    expect(result[COLUMN_KEYS.OPERATOR].current).toBe('');
  });

  it('keeps the Operator when only the subfield changes on the same Tag', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_245', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: OPERATORS.EQUAL },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    const result = applyMarcFieldChange({ item, name: 'marc_245_a', intl: marcIntl });

    expect(result[COLUMN_KEYS.OPERATOR].current).toBe(OPERATORS.EQUAL);
  });

  it('resets both Operator and Value when narrowing to a single position invalidates the current operator', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_008_p06_08', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: OPERATORS.CONTAINS },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    const result = applyMarcFieldChange({ item, name: 'marc_008_p06', intl: marcIntl });

    expect(result[COLUMN_KEYS.OPERATOR].current).toBe('');
    expect(result[COLUMN_KEYS.VALUE].current).toBe('');
  });

  it('keeps Operator and Value (just clearing operator options) through a mid-edit blip where the name becomes \'\'', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_008_p06_08', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: ['stale'], current: OPERATORS.IN },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    // MarcFieldControl emits '' momentarily (e.g. End briefly <= Start while typing a second End digit) --
    // this must not be treated as a deliberate field switch.
    const result = applyMarcFieldChange({ item, name: '', intl: marcIntl });

    expect(result[COLUMN_KEYS.FIELD].current).toBe('');
    expect(result[COLUMN_KEYS.OPERATOR].current).toBe(OPERATORS.IN);
    expect(result[COLUMN_KEYS.OPERATOR].options).toEqual([]);
    expect(result[COLUMN_KEYS.VALUE].current).toBe('a');
  });

  it('keeps Value after recovering from a mid-edit blip to a valid name on the same tag with a still-valid operator', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_008_p06_08', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: OPERATORS.IN },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    const blip = applyMarcFieldChange({ item, name: '', intl: marcIntl });
    const recovered = applyMarcFieldChange({ item: blip, name: 'marc_008_p06_08', intl: marcIntl });

    expect(recovered[COLUMN_KEYS.OPERATOR].current).toBe(OPERATORS.IN);
    expect(recovered[COLUMN_KEYS.VALUE].current).toBe('a');
  });

  it('keeps Value through a same-tag position width adjustment that passes through a blank intermediate', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_008_p06', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: OPERATORS.IN },
      [COLUMN_KEYS.VALUE]: { current: 'a' },
    };

    const blip = applyMarcFieldChange({ item, name: '', intl: marcIntl });
    const result = applyMarcFieldChange({ item: blip, name: 'marc_008_p06_08', intl: marcIntl });

    expect(result[COLUMN_KEYS.FIELD].current).toBe('marc_008_p06_08');
    expect(result[COLUMN_KEYS.OPERATOR].current).toBe(OPERATORS.IN);
    expect(result[COLUMN_KEYS.VALUE].current).toBe('a');
  });

  it('resets Value when retyping the Tag box through blank intermediates lands on a different field (regression)', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { current: 'marc_100_a', isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      [COLUMN_KEYS.OPERATOR]: { options: [], current: OPERATORS.CONTAINS },
      [COLUMN_KEYS.VALUE]: { current: 'Smith' },
    };

    const sequence = ['', '', 'marc_600_a'];
    const result = sequence.reduce(
      (currentItem, name) => applyMarcFieldChange({ item: currentItem, name, intl: marcIntl }),
      item,
    );

    expect(result[COLUMN_KEYS.FIELD].current).toBe('marc_600_a');
    expect(result[COLUMN_KEYS.VALUE].current).toBe('');
  });
});

describe('enterMarcFieldMode', () => {
  it('blanks the field into MARC mode and clears the operator and value cells', () => {
    const item = {
      [COLUMN_KEYS.FIELD]: { options: ['x'], current: 'title', dataType: 'stringType' },
      [COLUMN_KEYS.OPERATOR]: { options: [{ value: OPERATORS.EQUAL }], current: OPERATORS.EQUAL },
      [COLUMN_KEYS.VALUE]: { options: ['v'], source: {}, valueSourceApi: {}, current: 'hello' },
    };

    const result = enterMarcFieldMode(item);

    // Field cell keeps its other props (options), blanks the name, and flips into MARC mode.
    expect(result[COLUMN_KEYS.FIELD]).toEqual({
      options: ['x'],
      current: '',
      isMarc: true,
      dataType: MARC_DATA_TYPE,
    });
    expect(result[COLUMN_KEYS.OPERATOR]).toEqual({ options: [], current: '' });
    expect(result[COLUMN_KEYS.VALUE]).toEqual({
      options: undefined,
      source: undefined,
      valueSourceApi: undefined,
      current: '',
    });
  });
});

// A MARC-capable entity type: a normal queryable column plus the hidden generic marcType placeholder.
const marcColumns = [
  { name: 'title', labelAlias: 'Title', dataType: { dataType: 'stringType' }, queryable: true, visibleByDefault: true },
  {
    name: 'marc',
    labelAlias: 'MARC',
    labelAliasFullyQualified: 'MARC bibliographic',
    dataType: { dataType: 'marcType' },
    queryable: false,
    hidden: true,
  },
];

// Holds source in state so setSource actually re-renders the rows, the way QueryBuilderModal drives it.
const Harness = () => {
  const [source, setSource] = useState([sourceTemplate(getFieldOptions(marcColumns))]);

  return <RepeatableFields source={source} setSource={setSource} columns={marcColumns} entityTypeId="et-1" />;
};

const renderRepeatableFields = () => render(
  <Intl>
    <RootContext.Provider value={{ getDataOptions: () => [], getDataOptionsWithFetching: () => [] }}>
      <Harness />
    </RootContext.Provider>
  </Intl>,
);

describe('RepeatableFields MARC wiring', () => {
  it('enters MARC mode from the field dropdown and applies MarcFieldControl edits to the row', async () => {
    renderRepeatableFields();

    // Pick the "MARC field" option -> handleChange's sentinel branch runs enterMarcFieldMode.
    await userEvent.click(await screen.findByText('ui-plugin-query-builder.control.selection.placeholder'));
    await userEvent.click(await screen.findByText('MARC bibliographic'));

    // MARC mode is on: the MarcFieldControl is now rendered.
    const tag = await screen.findByTestId('marc-tag-0');

    expect(tag).toBeInTheDocument();

    // Completing the field makes MarcFieldControl emit a name -> handleMarcFieldChange applies it to the row,
    // which surfaces the operator dropdown for that row.
    fireEvent.change(tag, { target: { value: '245' } });
    fireEvent.change(screen.getByTestId('marc-subfield-0'), { target: { value: 'a' } });

    expect(await screen.findByTestId('operator-option-0')).toBeInTheDocument();
  });

  it('keeps Operator and Value through a real End-box keystroke sequence that transiently invalidates the field name', async () => {
    renderRepeatableFields();

    await userEvent.click(await screen.findByText('ui-plugin-query-builder.control.selection.placeholder'));
    await userEvent.click(await screen.findByText('MARC bibliographic'));

    fireEvent.change(await screen.findByTestId('marc-tag-0'), { target: { value: '008' } });
    fireEvent.change(screen.getByTestId('marc-position-from-0'), { target: { value: '06' } });

    fireEvent.change(await screen.findByTestId('operator-option-0'), { target: { value: OPERATORS.IN } });
    fireEvent.change(await screen.findByTestId('input-value-0'), { target: { value: 'a' } });

    expect(screen.getByTestId('operator-option-0').value).toBe(OPERATORS.IN);
    expect(screen.getByTestId('input-value-0').value).toBe('a');

    // Type "08" into End one keystroke at a time: the first keystroke ("0") makes End (0) <= Start (6), a
    // momentary blip where MarcFieldControl emits '' -- the row's Operator/Value must survive it.
    fireEvent.change(screen.getByTestId('marc-position-to-0'), { target: { value: '0' } });
    fireEvent.change(screen.getByTestId('marc-position-to-0'), { target: { value: '08' } });

    expect(screen.getByTestId('operator-option-0').value).toBe(OPERATORS.IN);
    expect(screen.getByTestId('input-value-0').value).toBe('a');
  });

  it('hides the Value cell and header together with Operator while the MARC field is incomplete', async () => {
    renderRepeatableFields();

    await userEvent.click(await screen.findByText('ui-plugin-query-builder.control.selection.placeholder'));
    await userEvent.click(await screen.findByText('MARC bibliographic'));

    const tag = await screen.findByTestId('marc-tag-0');

    userEvent.type(tag, '008');
    userEvent.type(screen.getByTestId('marc-position-from-0'), '35');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '37');
    fireEvent.change(await screen.findByTestId('operator-option-0'), { target: { value: OPERATORS.EQUAL } });
    fireEvent.change(await screen.findByTestId('input-value-0'), { target: { value: 'eng' } });

    // Switching to the Leader clears Start/End on leaving the Tag box, so the field is incomplete again.
    userEvent.clear(tag);
    userEvent.type(tag, 'ldr');
    act(() => { userEvent.tab(); });

    expect(screen.queryByTestId('operator-option-0')).not.toBeInTheDocument();
    expect(screen.queryByTestId('input-value-0')).not.toBeInTheDocument();
    expect(screen.queryByText('ui-plugin-query-builder.columns.value')).not.toBeInTheDocument();

    // Completing the new field brings the Operator back, unset: a new Tag carries nothing over.
    userEvent.type(screen.getByTestId('marc-position-from-0'), '06');

    expect(screen.getByTestId('operator-option-0').value).toBe('');
    expect(screen.queryByTestId('input-value-0')).not.toBeInTheDocument();
  });
});

const marcRow = (id) => ({
  id,
  [COLUMN_KEYS.BOOLEAN]: { options: [], current: '' },
  [COLUMN_KEYS.FIELD]: { options: [], current: '', isMarc: true, dataType: MARC_DATA_TYPE },
  [COLUMN_KEYS.OPERATOR]: { options: [], current: '' },
  [COLUMN_KEYS.VALUE]: { current: '' },
});

const DeletionHarness = () => {
  const [source, setSource] = useState([marcRow('row-a'), marcRow('row-b')]);

  return (
    <>
      <button type="button" data-testid="delete-row-0" onClick={() => setSource((rows) => rows.slice(1))}>del</button>
      <RepeatableFields source={source} setSource={setSource} columns={marcColumns} entityTypeId="et-1" />
    </>
  );
};

describe('RepeatableFields row identity', () => {
  it('keeps a MARC row\'s own input when a sibling row above it is removed (rows keyed by id)', () => {
    render(
      <Intl>
        <RootContext.Provider value={{ getDataOptions: () => [], getDataOptionsWithFetching: () => [] }}>
          <DeletionHarness />
        </RootContext.Provider>
      </Intl>,
    );

    fireEvent.change(screen.getByTestId('marc-tag-0'), { target: { value: '11' } });
    fireEvent.change(screen.getByTestId('marc-tag-1'), { target: { value: '222' } });

    fireEvent.click(screen.getByTestId('delete-row-0'));

    expect(screen.getByTestId('marc-tag-0').value).toBe('222');
  });

  it('preserves a surviving invalid MARC row\'s own input when an equally-invalid row above it is removed', () => {
    render(
      <Intl>
        <RootContext.Provider value={{ getDataOptions: () => [], getDataOptionsWithFetching: () => [] }}>
          <DeletionHarness />
        </RootContext.Provider>
      </Intl>,
    );

    fireEvent.change(screen.getByTestId('marc-tag-0'), { target: { value: '11' } });
    fireEvent.change(screen.getByTestId('marc-tag-1'), { target: { value: '22' } });

    fireEvent.click(screen.getByTestId('delete-row-0'));

    expect(screen.getByTestId('marc-tag-0').value).toBe('22');
  });
});

const ReseedHarness = () => {
  const [source, setSource] = useState([marcRow('row-1')]);
  const reseed = () => setSource((prev) => attachRowIds([marcRow('fresh')], prev));

  return (
    <>
      <button type="button" data-testid="reseed" onClick={reseed}>reseed</button>
      <RepeatableFields source={source} setSource={setSource} columns={marcColumns} entityTypeId="et-1" />
    </>
  );
};

describe('RepeatableFields re-seed (entity-type load)', () => {
  it('keeps the row mounted so its field state survives a re-seed (attachRowIds reuses the id)', () => {
    render(
      <Intl>
        <RootContext.Provider value={{ getDataOptions: () => [], getDataOptionsWithFetching: () => [] }}>
          <ReseedHarness />
        </RootContext.Provider>
      </Intl>,
    );

    fireEvent.change(screen.getByTestId('marc-tag-0'), { target: { value: '245' } });
    fireEvent.click(screen.getByTestId('reseed'));

    expect(screen.getByTestId('marc-tag-0').value).toBe('245');
  });
});

// UIPQB-295: an array of UUIDs gets the same operator set as a scalar UUID column once a field is picked.
const uuidArrayColumns = [
  {
    name: 'statistical_code_ids',
    labelAlias: 'Statistical code UUIDs',
    dataType: { dataType: 'jsonbArrayType', itemDataType: { dataType: 'rangedUUIDType' } },
    queryable: true,
    visibleByDefault: true,
  },
];

const ColumnsHarness = ({ columns }) => {
  const [source, setSource] = useState([sourceTemplate(getFieldOptions(columns))]);

  return <RepeatableFields source={source} setSource={setSource} columns={columns} entityTypeId="et-1" />;
};

describe('RepeatableFields operator set for arrays of UUIDs', () => {
  it('offers the UUID operators when an array-of-UUIDs field is selected', async () => {
    render(
      <Intl>
        <RootContext.Provider value={{ getDataOptions: () => [], getDataOptionsWithFetching: () => [] }}>
          <ColumnsHarness columns={uuidArrayColumns} />
        </RootContext.Provider>
      </Intl>,
    );

    await userEvent.click(await screen.findByText('ui-plugin-query-builder.control.selection.placeholder'));
    await userEvent.click(await screen.findByText('Statistical code UUIDs'));

    const operatorSelect = await screen.findByTestId('operator-option-0');
    const offered = Array.from(operatorSelect.querySelectorAll('option'))
      .map((option) => option.value)
      .filter(Boolean);

    expect(offered).toEqual([OPERATORS.EQUAL, OPERATORS.IN, OPERATORS.NOT_IN, OPERATORS.EMPTY]);
  });
});
