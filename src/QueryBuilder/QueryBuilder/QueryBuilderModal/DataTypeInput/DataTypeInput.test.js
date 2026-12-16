import { useState } from 'react';
import { act, render, cleanup, fireEvent, waitFor, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noop } from 'lodash';
import { FormattedMessage } from 'react-intl';
import { QueryClient, QueryClientProvider } from 'react-query';
import Intl from '../../../../../test/jest/__mock__/intlProvider.mock';
import '../../../../../test/jest/__mock__/resizeObserver.mock';
import { DataTypeInput } from './DataTypeInput';
import { DATA_TYPES } from '../../../../constants/dataTypes';
import { OPERATORS } from '../../../../constants/operators';
import { RootContext } from '../../../../context/RootContext';
import { DATA_OPTIONS_LOAD_FAILED } from '../../../../hooks/useDataOptions';

let mockSelectedOrganizations;

jest.mock('@folio/stripes/core', () => ({
  ...jest.requireActual('@folio/stripes/core'),
  Pluggable: ({ children, initialFilters, hiddenFilters, isMultiSelect, selectVendor }) => (
    <div>
      <button
        data-testid="organization-plugin-select"
        type="button"
        onClick={() => {
          const selectedOrganizations = mockSelectedOrganizations ?? [
            { id: 'org-1-id', name: 'Organization One', code: 'ORG_ONE' },
            { id: 'org-2-id', name: 'Organization Two', code: 'ORG_TWO' },
          ];

          selectVendor?.(isMultiSelect ? selectedOrganizations : selectedOrganizations[0]);
        }}
      >
        {children}
      </button>
      <span data-testid="pluggable-props">{JSON.stringify({ initialFilters, hiddenFilters })}</span>
    </div>
  ),
  useOkapiKy: jest.fn().mockReturnValue({
    okapi: 'test',
  }),
}));

jest.mock('../../../../hooks/useTenantTimezone', () => jest.fn(() => ({
  tenantTimezone: 'UTC',
})));

const queryClient = new QueryClient();
const mockSource = {
  source: {
    entityTypeId: '1',
    columnName: 'test',
  },
};

const renderDataTypeInput = ({
  onChange,
  dataType,
  operator,
  source,
  valueSourceApi,
  availableValues,
  value,
  fieldName,
  getDataOptionsWithFetching = () => [
    { label: 'Available', value: 'available' },
    { label: 'Checked out', value: 'checked' },
  ],
}) => render(
  <Intl>
    <RootContext.Provider
      value={{
        getDataOptionsWithFetching,
      }}
    >
      <QueryClientProvider client={queryClient}>
        <DataTypeInput
          onChange={onChange}
          dataType={dataType}
          operator={operator}
          source={source}
          valueSourceApi={valueSourceApi}
          availableValues={availableValues}
          getParamsSource={noop}
          value={value}
          fieldName={fieldName}
        />
      </QueryClientProvider>,
    </RootContext.Provider>
  </Intl>,
);

const arr = [
  {
    dataType: DATA_TYPES.StringType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-single-stringType',
    onChange: jest.fn(),
    availableValues: [],
  },
  {
    dataType: DATA_TYPES.StringType,
    operator: OPERATORS.NOT_IN,
    componentTestId: 'data-input-select-multi-stringType',
    availableValues: [],
  },
  {
    dataType: DATA_TYPES.StringType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-text-stringType',
    onChange: jest.fn(),
  },

  {
    dataType: DATA_TYPES.BooleanType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-boolType',
    onChange: jest.fn(),
  },
  {
    dataType: DATA_TYPES.RangedUUIDType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-text-rangedUUIDType',
  },
  {
    dataType: DATA_TYPES.StringUUIDType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-text-stringUUIDType',
  },
  {
    dataType: DATA_TYPES.OpenUUIDType,
    operator: OPERATORS.IN,
    componentTestId: 'data-input-textarea',
    onChange: jest.fn(),
  },
  {
    dataType: DATA_TYPES.OpenUUIDType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-text-openUUIDType',
    onChange: jest.fn(),
  },
  {
    dataType: DATA_TYPES.ArrayType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-single-arrayType',
    onChange: jest.fn(),
    source: mockSource,
  },
  {
    dataType: DATA_TYPES.ArrayType,
    operator: OPERATORS.CONTAINS,
    componentTestId: 'data-input-text-arrayType',
    onChange: jest.fn(),
  },
  {
    dataType: DATA_TYPES.ArrayType,
    operator: OPERATORS.STARTS_WITH,
    componentTestId: 'data-input-text-arrayType',
    onChange: jest.fn(),
  },
  {
    dataType: DATA_TYPES.JsonbArrayType,
    operator: OPERATORS.CONTAINS,
    componentTestId: 'data-input-text-jsonbArrayType',
    onChange: jest.fn(),
  },
  {
    dataType: DATA_TYPES.EnumType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-arrayType',
    onChange: jest.fn(),
    availableValues: ['available', 'checked'],
  },
  {
    dataType: DATA_TYPES.EnumType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-arrayType',
    onChange: jest.fn(),
    source: mockSource,
  },
  {
    dataType: DATA_TYPES.StringType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-single-stringType',
    onChange: jest.fn(),
    valueSourceApi: { path: '/value-source-api' },
  },
  {
    dataType: DATA_TYPES.DateType,
    operator: OPERATORS.GREATER_THAN,
    componentTestId: 'data-input-dateType',
    onChange: jest.fn(),
  },
  {
    dataType: DATA_TYPES.DateTimeType,
    operator: OPERATORS.GREATER_THAN,
    componentTestId: 'data-input-dateTimeType',
    onChange: jest.fn(),
  },
  {
    dataType: DATA_TYPES.BooleanType,
    operator: OPERATORS.EMPTY,
    componentTestId: 'data-input-select-booleanType',
    onChange: jest.fn(),
    expectedOnChangeArgs: [true, undefined, 'value'],
  },
  {
    dataType: DATA_TYPES.BooleanType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-boolType',
    onChange: jest.fn(),
    value: 'False',
    availableValues: [
      { label: 'True', value: true },
      { label: 'False', value: false },
    ],
  },
  {
    dataType: DATA_TYPES.BooleanType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-boolType',
    onChange: jest.fn(),
    value: 'True',
    availableValues: [
      { label: 'True', value: true },
      { label: 'False', value: false },
    ],
  },
  {
    dataType: DATA_TYPES.StringType,
    operator: OPERATORS.EQUAL,
    componentTestId: 'data-input-select-single-stringType',
    onChange: jest.fn(),
    availableValues: [
      { label: 'Available', value: 'available' },
      { label: 'Checked out', value: 'checked' },
    ],
    expectedOnChangeArgs: ['available', undefined, 'value'],
  },
  {
    dataType: 'DEFAULT',
    operator: OPERATORS.GREATER_THAN,
    componentTestId: 'data-input-text-default',
    onChange: jest.fn(),
  },
];

describe('DataTypeInput', () => {
  afterEach(() => {
    cleanup();
  });

  for (const {
    dataType,
    operator,
    componentTestId,
    text,
    onChange,
    source,
    valueSourceApi,
    availableValues,
    value,
    expectedOnChangeArgs,
  } of arr) {
    it(`should render correct component based on ${dataType} and ${operator}`, async () => {
      const {
        queryByTestId,
        queryByText,
      } = renderDataTypeInput({ dataType, operator, onChange, source, valueSourceApi, availableValues, value });
      const el = queryByTestId(componentTestId || '') || queryByText(text || '');

      await waitFor(() => {
        expect(el).toBeVisible();
      });

      if (onChange) {
        const isTextInput = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';

        if (isTextInput) {
          const testValue = dataType === DATA_TYPES.BooleanType ? 'true' : 2;

          fireEvent.change(el, { target: { value: testValue } });
          expect(onChange).toHaveBeenCalled();
        } else if (expectedOnChangeArgs) {
          fireEvent.click(el.querySelector('button'));

          await waitFor(() => {
            fireEvent.click(document.querySelector('[role="option"]'));
            expect(onChange).toHaveBeenCalledWith(...expectedOnChangeArgs);
          });
        }
      }
    });
  }
});

describe('DataTypeInput source fetch failures', () => {
  afterEach(() => {
    cleanup();
  });

  it('falls back to free text when valueSourceApi options fail to load', async () => {
    const { findByTestId, queryByTestId } = renderDataTypeInput({
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      valueSourceApi: { path: '/value-source-api' },
      getDataOptionsWithFetching: () => DATA_OPTIONS_LOAD_FAILED,
    });

    expect(await findByTestId('data-input-text-stringType')).toBeVisible();
    expect(queryByTestId('data-input-select-single-stringType')).not.toBeInTheDocument();
  });

  it('falls back to free text for select-only controls when options fail to load', async () => {
    const { findByTestId, queryByTestId } = renderDataTypeInput({
      dataType: DATA_TYPES.EnumType,
      operator: OPERATORS.EQUAL,
      valueSourceApi: { path: '/value-source-api' },
      getDataOptionsWithFetching: () => DATA_OPTIONS_LOAD_FAILED,
    });

    expect(await findByTestId('data-input-text-enumType')).toBeVisible();
    expect(queryByTestId('data-input-select-arrayType')).not.toBeInTheDocument();
  });

  it('normalizes multi-select fallback values for free text entry', async () => {
    const { findByTestId } = renderDataTypeInput({
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      valueSourceApi: { path: '/value-source-api' },
      value: [
        { value: 'value1', label: 'Label 1' },
        { value: 'value2', label: 'Label 2' },
      ],
      getDataOptionsWithFetching: () => DATA_OPTIONS_LOAD_FAILED,
    });

    expect(await findByTestId('data-input-text-stringType')).toHaveValue('value1, value2');
  });
});

describe('DataTypeInput with organization Pluggable', () => {
  afterEach(() => {
    mockSelectedOrganizations = undefined;
  });

  it('renders multi select and organization Pluggable when operator is IN and source is organization', async () => {
    const onChangeMock = jest.fn();

    const {
      getByTestId,
      getByText,
    } = renderDataTypeInput({
      dataType: DATA_TYPES.ArrayType,
      operator: OPERATORS.IN,
      source: { name: 'organization' },
      onChange: onChangeMock,
      availableValues: ['a', 'b'],
    });

    await waitFor(() => {
      expect(getByTestId('data-input-select-multi-arrayType')).toBeVisible();
      expect(getByText(/control.search.button.organization/)).toBeVisible();
      expect(JSON.parse(getByTestId('pluggable-props').innerHTML)).toEqual({});
    });
  });

  it('uses organization code as the label for multi-select organization code lookup selections', async () => {
    const onChangeMock = jest.fn();

    const { getByTestId } = renderDataTypeInput({
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      source: { name: 'organization', columnName: 'code' },
      onChange: onChangeMock,
      value: [],
    });

    fireEvent.click(getByTestId('organization-plugin-select'));

    expect(onChangeMock).toHaveBeenCalledWith(
      [
        { value: 'org-1-id', label: 'ORG_ONE' },
        { value: 'org-2-id', label: 'ORG_TWO' },
      ],
      undefined,
      'value',
    );
  });

  it('uses organization name as the label for multi-select organization name lookup selections', async () => {
    const onChangeMock = jest.fn();

    const { getByTestId } = renderDataTypeInput({
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      source: { name: 'organization', columnName: 'name' },
      onChange: onChangeMock,
      value: [],
    });

    fireEvent.click(getByTestId('organization-plugin-select'));

    expect(onChangeMock).toHaveBeenCalledWith(
      [
        { value: 'org-1-id', label: 'Organization One' },
        { value: 'org-2-id', label: 'Organization Two' },
      ],
      undefined,
      'value',
    );
  });

  it('falls back to organization name when selected records do not contain the source column', async () => {
    const onChangeMock = jest.fn();

    const { getByTestId } = renderDataTypeInput({
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      source: { name: 'organization', columnName: 'missingColumn' },
      onChange: onChangeMock,
      value: [],
    });

    fireEvent.click(getByTestId('organization-plugin-select'));

    expect(onChangeMock).toHaveBeenCalledWith(
      [
        { value: 'org-1-id', label: 'Organization One' },
        { value: 'org-2-id', label: 'Organization Two' },
      ],
      undefined,
      'value',
    );
  });

  it('falls back to organization id when selected records do not contain the source column or name', async () => {
    const onChangeMock = jest.fn();

    mockSelectedOrganizations = [
      { id: 'org-1-id' },
      { id: 'org-2-id' },
    ];

    const { getByTestId } = renderDataTypeInput({
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      source: { name: 'organization', columnName: 'code' },
      onChange: onChangeMock,
      value: [],
    });

    fireEvent.click(getByTestId('organization-plugin-select'));

    expect(onChangeMock).toHaveBeenCalledWith(
      [
        { value: 'org-1-id', label: 'org-1-id' },
        { value: 'org-2-id', label: 'org-2-id' },
      ],
      undefined,
      'value',
    );
  });

  it('should render single select and donor Pluggable when operator is EQUAL and source is donor_organization', async () => {
    const onChangeMock = jest.fn();

    const {
      getByTestId,
      getByText,
    } = renderDataTypeInput({
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      source: { name: 'donor_organization' },
      onChange: onChangeMock,
      availableValues: ['a', 'b'],
    });

    await waitFor(() => {
      expect(getByTestId('data-input-select-single-stringType')).toBeVisible();
      expect(getByText(/control.search.button.donor_organization/)).toBeVisible();
      expect(JSON.parse(getByTestId('pluggable-props').innerHTML)).toEqual({
        initialFilters: { isDonor: 'true' },
        hiddenFilters: ['isDonor'],
      });
    });
  });
});

describe('DataTypeInput MARC position controls', () => {
  const HINT_ID = 'ui-plugin-query-builder.marc.position.hint';
  const PATTERN_HINT_ID = 'ui-plugin-query-builder.marc.position.hintPattern';
  const WHOLE_HINT_ID = 'ui-plugin-query-builder.marc.blank.hint';
  const BLANK_ERROR_ID = 'ui-plugin-query-builder.marc.validation.blank';

  const hintCallsFor = () => FormattedMessage.mock.calls
    .map(([props]) => props)
    .filter((props) => props.id === HINT_ID);

  afterEach(() => {
    cleanup();
    FormattedMessage.mockClear();
  });

  it('shows the position-width hint for a single-position MARC field', () => {
    const { getByText } = renderDataTypeInput({
      fieldName: 'marc_008_p06',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: '',
      onChange: jest.fn(),
    });

    expect(getByText(HINT_ID)).toBeInTheDocument();
    expect(hintCallsFor()).toEqual([
      expect.objectContaining({ values: { width: 1, range: '06' } }),
    ]);
  });

  it('shows the position-width hint for a range', () => {
    const { getByText } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: '',
      onChange: jest.fn(),
    });

    expect(getByText(HINT_ID)).toBeInTheDocument();
    expect(hintCallsFor()).toEqual([
      expect.objectContaining({ values: { width: 3, range: '35-37' } }),
    ]);
  });

  it('shows no position hint for a non-position MARC field', () => {
    const { queryByText } = renderDataTypeInput({
      fieldName: 'marc_245_a',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: '',
      onChange: jest.fn(),
    });

    expect(queryByText(HINT_ID)).not.toBeInTheDocument();
    expect(hintCallsFor()).toEqual([]);
  });

  it('shows an error when a single value is the wrong length for the range', () => {
    const { getByRole, getByTestId, queryByTestId } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: 'ab',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(HINT_ID);
    expect(getByTestId('data-input-text-stringType')).toHaveAttribute('aria-invalid', 'true');
    // No separate, unassociated warning element alongside the accessible one.
    expect(queryByTestId('marc-position-warning')).not.toBeInTheDocument();
  });

  it('hides the hint while the error is showing, so the sentence appears only once', () => {
    const { getAllByText, getByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: 'ab',
      onChange: jest.fn(),
    });

    expect(getAllByText(HINT_ID)).toHaveLength(1);
    expect(getByRole('alert')).toHaveTextContent(HINT_ID);
  });

  it('shows no error once the value matches the width', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: 'eng',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toBeEmptyDOMElement();
  });

  it('shows an error when any one value in an in/nin list is the wrong length, not just the first', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      value: 'eng,x',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(HINT_ID);
  });

  it('shows an error when the first value (not just a later one) in an in/nin list is the wrong length', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.NOT_IN,
      value: 'x,eng',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(HINT_ID);
  });

  it('shows no error when every value in an in/nin list matches the width', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      value: 'eng,abc',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toBeEmptyDOMElement();
  });

  it('measures an eq value with a comma as a single token, not a comma-split list', () => {
    // 'a,b' is 3 characters; measured as one eq value against a 3-byte range it's an exact match. Splitting
    // it on the comma (as in/nin values are split) would wrongly produce two 1-char tokens and flag it.
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: 'a,b',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toBeEmptyDOMElement();
  });

  it('checks each item of an in-list value supplied as an array (reopened saved query shape)', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      value: ['eng', 'x'],
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(HINT_ID);
  });

  it('accepts a short value for contains on a range', () => {
    const { queryByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p16_17',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.CONTAINS,
      value: 'D',
      onChange: jest.fn(),
    });

    expect(queryByRole('alert')).toBeEmptyDOMElement();
  });

  it('accepts a short value for starts_with on a range', () => {
    const { queryByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p16_17',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.STARTS_WITH,
      value: 'D',
      onChange: jest.fn(),
    });

    expect(queryByRole('alert')).toBeEmptyDOMElement();
  });

  it('still shows the length error for equals on the same range with a short value', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_008_p16_17',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: 'D',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(HINT_ID);
  });

  it('shows no error and no aria-invalid while the value is right', () => {
    const { getByTestId } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: 'e\\g',
      onChange: jest.fn(),
    });

    expect(getByTestId('data-input-text-stringType')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the Leader its position hint too', () => {
    const { getByText } = renderDataTypeInput({
      fieldName: 'marc_ldr_p05_07',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value: '',
      onChange: jest.fn(),
    });

    expect(getByText(HINT_ID)).toBeInTheDocument();
    expect(hintCallsFor()).toEqual([
      expect.objectContaining({ values: { width: 3, range: '05-07' } }),
    ]);
  });

  it('describes the 1-to-width rule, not the exact width, for contains on a range', () => {
    const { getByText, queryByText } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.CONTAINS,
      value: '',
      onChange: jest.fn(),
    });

    expect(getByText(PATTERN_HINT_ID)).toBeInTheDocument();
    expect(queryByText(HINT_ID)).not.toBeInTheDocument();
  });

  it.each([
    [OPERATORS.CONTAINS],
    [OPERATORS.STARTS_WITH],
  ])('shows an error when a %s value is longer than the range', (operator) => {
    const { getByRole, getByTestId } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator,
      value: 'engl',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(PATTERN_HINT_ID);
    expect(getByTestId('data-input-text-stringType')).toHaveAttribute('aria-invalid', 'true');
  });

  it.each([
    ['a #', 'e#g'],
    ['a space', 'e g'],
  ])('rejects %s in a position value, saying to use \\ instead', (_label, value) => {
    const { getByRole, getByTestId, getAllByText } = renderDataTypeInput({
      fieldName: 'marc_008_p35_37',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.EQUAL,
      value,
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(BLANK_ERROR_ID);
    expect(getByTestId('data-input-text-stringType')).toHaveAttribute('aria-invalid', 'true');
    // The error replaces the hint rather than stacking with it.
    expect(getAllByText(BLANK_ERROR_ID)).toHaveLength(1);
  });

  it('rejects a # in an in list even when every value is the right length', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_ldr_p06',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.IN,
      value: 'a,#',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(BLANK_ERROR_ID);
  });

  it.each([
    ['marc_006'],
    ['marc_007'],
    ['marc_008'],
  ])('reminds to use \\ for blanks under a whole %s value', (fieldName) => {
    const { getByText, queryByText } = renderDataTypeInput({
      fieldName,
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.CONTAINS,
      value: '',
      onChange: jest.fn(),
    });

    expect(getByText(WHOLE_HINT_ID)).toBeInTheDocument();
    expect(queryByText(HINT_ID)).not.toBeInTheDocument();
  });

  it.each([
    ['marc_001'],
    ['marc_005'],
    ['marc_009'],
    ['marc_245'],
    ['marc_245_a'],
  ])('shows no blank reminder under %s', (fieldName) => {
    const { queryByText } = renderDataTypeInput({
      fieldName,
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.CONTAINS,
      value: '',
      onChange: jest.fn(),
    });

    expect(queryByText(WHOLE_HINT_ID)).not.toBeInTheDocument();
  });

  it('rejects a space in a whole 008 value and hides the reminder while showing the error', () => {
    const { getByRole, getByTestId, queryByText } = renderDataTypeInput({
      fieldName: 'marc_008',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.CONTAINS,
      value: '1985 nyu',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toHaveTextContent(BLANK_ERROR_ID);
    expect(getByTestId('data-input-text-stringType')).toHaveAttribute('aria-invalid', 'true');
    expect(queryByText(WHOLE_HINT_ID)).not.toBeInTheDocument();
  });

  it('accepts backslash blanks of any length in a whole 008 value', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_008',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.CONTAINS,
      value: '1985\\\\nyu',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toBeEmptyDOMElement();
  });

  it('does not check a space in a whole 245 value', () => {
    const { getByRole } = renderDataTypeInput({
      fieldName: 'marc_245',
      dataType: DATA_TYPES.StringType,
      operator: OPERATORS.CONTAINS,
      value: 'the art of',
      onChange: jest.fn(),
    });

    expect(getByRole('alert')).toBeEmptyDOMElement();
  });
});

describe('DataTypeInput MARC length errors wait for the value to be finished', () => {
  const HINT_ID = 'ui-plugin-query-builder.marc.position.hint';
  const BLANK_ERROR_ID = 'ui-plugin-query-builder.marc.validation.blank';

  // A controlled input, as in a real row: what is typed comes back through `value`.
  const TypedValue = ({ operator }) => {
    const [value, setValue] = useState('');

    return (
      <Intl>
        <RootContext.Provider value={{ getDataOptionsWithFetching: noop }}>
          <QueryClientProvider client={queryClient}>
            <DataTypeInput
              fieldName="marc_008_p01_02"
              dataType={DATA_TYPES.StringType}
              operator={operator}
              value={value}
              onChange={setValue}
              getParamsSource={noop}
            />
          </QueryClientProvider>
        </RootContext.Provider>
      </Intl>
    );
  };

  const typeInto = (operator, text) => {
    render(<TypedValue operator={operator} />);

    const input = screen.getByTestId('data-input-text-stringType');

    userEvent.type(input, text);

    return input;
  };

  // user-event and Testing Library can resolve different copies of @testing-library/dom, and then user-event's
  // events aren't wrapped in act. Without this the re-render after the blur lands after the assertions.
  const leaveBox = () => act(() => { userEvent.tab(); });

  afterEach(cleanup);

  it.each([
    [OPERATORS.EQUAL, 'S'],
    [OPERATORS.NOT_EQUAL, 'S'],
    [OPERATORS.IN, 'ab,'],
    [OPERATORS.NOT_IN, 'ab,c'],
  ])('keeps the reminder, with no error, while a %s value is being typed', (operator, text) => {
    const input = typeInto(operator, text);

    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
    expect(screen.getByText(HINT_ID)).toBeInTheDocument();
  });

  it('flags a short value once the user leaves the box', () => {
    const input = typeInto(OPERATORS.EQUAL, 'S');

    leaveBox();

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(HINT_ID);
  });

  it('goes quiet again while the user is back in the box, even if the value is still short', () => {
    const input = typeInto(OPERATORS.IN, 'ab,');

    leaveBox();
    expect(input).toHaveAttribute('aria-invalid', 'true');

    userEvent.type(input, 'c');

    expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('flags a # straight away, since typing more cannot fix it', () => {
    typeInto(OPERATORS.EQUAL, '#');

    expect(screen.getByRole('alert')).toHaveTextContent(BLANK_ERROR_ID);
  });
});
