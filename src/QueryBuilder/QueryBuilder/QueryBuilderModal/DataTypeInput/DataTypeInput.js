import {
  Datepicker,
  MultiSelection,
  Selection,
  TextArea,
  TextField,
} from '@folio/stripes/components';
import { Pluggable } from '@folio/stripes/core';
import PropTypes from 'prop-types';

import { FormattedMessage } from 'react-intl';
import { COLUMN_KEYS } from '../../../../constants/columnKeys';
import {
  DATA_TYPES,
  ORGANIZATIONS_TYPE_DONOR,
  ORGANIZATIONS_TYPES,
} from '../../../../constants/dataTypes';
import { OPERATORS } from '../../../../constants/operators';
import useTenantTimezone from '../../../../hooks/useTenantTimezone';
import { getMarcPositionRangeLabel, getMarcPositionWidth, isMarcPositionTarget } from '../../helpers/marcFields';
import { getTransformedValue } from '../../helpers/query';
import { hasValueOptions, staticBooleanOptions } from '../../helpers/selectOptions';
import { SelectionContainer } from '../SelectionContainer/SelectionContainer';

import css from '../../../QueryBuilder.css';

const fallbackInputPropsByDataType = {
  [DATA_TYPES.IntegerType]: {
    type: 'number',
    textClass: css.NumberInput,
  },
  [DATA_TYPES.NumberType]: {
    type: 'number',
    textClass: css.NumberInput,
  },
};

const getFallbackInputValue = (inputValue) => {
  if (!Array.isArray(inputValue)) return inputValue;

  return inputValue
    .map((item) => item?.value ?? item?.id ?? item?.label ?? item)
    .filter((item) => item !== undefined && item !== null && typeof item !== 'object')
    .join(', ');
};

const getOrganizationSelectionLabel = (item, columnName) => item?.[columnName] ?? item?.name ?? item?.id;

function getOrganizationPluginButton(source, multi, onChange, value, index) {
  if (!ORGANIZATIONS_TYPES.includes(source?.name)) {
    return { organizationPluginButton: null, multiSelectionEmptyMessage: undefined };
  }

  let extraProps = {};

  if (multi) {
    extraProps = {
      ...extraProps,
      selectVendor: (selectedItems) => {
        const normalizedItems = selectedItems.map((item) => ({
          value: item.id,
          label: getOrganizationSelectionLabel(item, source.columnName),
        }));

        onChange(
          [...(Array.isArray(value) ? value : []), ...normalizedItems],
          index,
          COLUMN_KEYS.VALUE,
        );
      },
      isMultiSelect: true,
    };
  }

  if (source.name === ORGANIZATIONS_TYPE_DONOR) {
    extraProps = {
      ...extraProps,
      initialFilters: { isDonor: 'true' },
      hiddenFilters: ['isDonor'],
    };
  }

  return {
    organizationPluginButton: (
      <Pluggable
        id="organization-plugin"
        type="find-organization"
        usePortal
        aria-haspopup="true"
        dataKey="organization"
        searchButtonStyle="link"
        searchLabel={<FormattedMessage id={`ui-plugin-query-builder.control.search.button.${source.name}`} />}
        selectVendor={(e) => onChange(e.id, index, COLUMN_KEYS.VALUE)}
        {...extraProps}
      >
        <FormattedMessage id={`ui-plugin-query-builder.control.search.button.${source.name}`} />
      </Pluggable>
    ),
    multiSelectionEmptyMessage: (
      <FormattedMessage id={`ui-plugin-query-builder.noOptionsAvailable.${source.name}`} />
    ),
  };
}

export const DataTypeInput = ({
  availableValues,
  onChange,
  dataType,
  className,
  index,
  operator,
  source,
  valueSourceApi,
  fieldName,
  value,
  entityTypeId,
  ...rest
}) => {
  const isInRelatedOperator = [OPERATORS.IN, OPERATORS.NOT_IN].includes(operator);
  const isEqualRelatedOperator = [OPERATORS.EQUAL, OPERATORS.NOT_EQUAL].includes(operator);
  const isEmptyRelatedOperator = [OPERATORS.EMPTY].includes(operator);
  const hasSourceOrValues = hasValueOptions({ values: availableValues, source, valueSourceApi });

  const { tenantTimezone: timezone } = useTenantTimezone();

  const textControl = ({ dataTestId, type = 'text', value: inputValue, textClass, warning }) => {
    const onKeyDown = (event) => {
      // prevent typing e, +, - in number type
      if (type === 'number' && (event.keyCode === 69 || event.keyCode === 187 || event.keyCode === 189)) {
        event.preventDefault();
      }
    };

    return (
      <TextField
        data-testid={dataTestId}
        onChange={(e) => onChange(e.target.value, index, COLUMN_KEYS.VALUE)}
        onKeyDown={onKeyDown}
        type={type}
        className={textClass}
        value={inputValue}
        warning={warning}
        {...rest}
      />
    );
  };

  const textAreaControl = () => (
    <TextArea
      data-testid="data-input-textarea"
      rows={1}
      onChange={(e) => onChange(e.target.value, index, COLUMN_KEYS.VALUE)}
    />
  );

  const fallbackInputControl = (inputValue) => {
    return textControl({
      dataTestId: `data-input-text-${dataType}`,
      value: getFallbackInputValue(inputValue),
      ...fallbackInputPropsByDataType[dataType],
    });
  };

  const selectControl = ({ testId, value: inputValue, values = availableValues }) => (
    <SelectionContainer
      fieldName={fieldName}
      component={Selection}
      source={source}
      valueSourceApi={valueSourceApi}
      entityTypeId={entityTypeId}
      testId={testId}
      availableValues={values}
      value={inputValue}
      fallback={fallbackInputControl(inputValue)}
      onChange={(selectedValue) => onChange(selectedValue, index, COLUMN_KEYS.VALUE)}
      {...rest}
    />
  );

  const multiSelectControl = ({ testId, value: inputValue, emptyMessage = '' } = {}) => (
    <SelectionContainer
      fieldName={fieldName}
      operator={operator}
      testId={testId}
      component={MultiSelection}
      source={source}
      valueSourceApi={valueSourceApi}
      entityTypeId={entityTypeId}
      availableValues={availableValues}
      onChange={(selectedItems) => onChange(selectedItems, index, COLUMN_KEYS.VALUE)}
      isMulti
      emptyMessage={emptyMessage}
      value={inputValue}
      fallback={fallbackInputControl(inputValue)}
      {...rest}
    />
  );

  // DateType: treat value as plain YYYY-MM-DD (timezone agnostic) by setting the timezone to UTC and setting the backendDateStandard to YYYY-MM-DD
  const datePickerControl = () => (
    <Datepicker
      timeZone="UTC"
      backendDateStandard="YYYY-MM-DD"
      data-testid="data-input-dateType"
      onChange={(e, _unusedValue, formattedValue) => onChange(formattedValue, index, COLUMN_KEYS.VALUE)}
      {...rest}
      value={value || ''}
    />
  );

  // DateTimeType: timezone logic (store value without trailing Z after user selection)
  const dateTimePickerControl = () => {
    const selectedValue = value;
    const formattedSelectedDate = selectedValue ? `${selectedValue}Z` : selectedValue;

    return (
      <Datepicker
        timeZone={timezone}
        data-testid="data-input-dateTimeType"
        onChange={(e, _unusedValue, formattedValue) => {
          onChange(formattedValue.replace('Z', ''), index, COLUMN_KEYS.VALUE);
        }}
        {...rest}
        value={formattedSelectedDate}
      />
    );
  };

  const stringTypeControls = (testIdPostfix = 'stringType') => {
    const isInRelatedWithOptions = isInRelatedOperator && hasSourceOrValues;
    const isEqualRelatedWithOptions = isEqualRelatedOperator && hasSourceOrValues;

    const { organizationPluginButton, multiSelectionEmptyMessage } = getOrganizationPluginButton(
      source,
      isInRelatedWithOptions,
      onChange,
      value,
      index,
    );

    if (isMarcPositionTarget(fieldName)) {
      const width = getMarcPositionWidth(fieldName);
      const range = getMarcPositionRangeLabel(fieldName);
      // Comma-splitting only makes sense for in/nin, where the value is a list of position tokens (either
      // typed as "a,b" or carried as an array from a reopened saved query). For eq/ne the whole value is one
      // token — splitting it on a comma would wrongly flag a comma that's part of a single value's bytes.
      const transformedValue = isInRelatedOperator ? getTransformedValue(value) : value;
      const tokens = Array.isArray(transformedValue) ? transformedValue : [transformedValue];
      // Don't warn about an untouched value (nothing typed yet) — only check length once there's something
      // to measure. A real (non-empty) entry is checked even if it's just one of several in/nin tokens.
      // Pattern operators (contains, starts_with) match substrings within the range, so a value shorter than
      // the range width is correct and expected — no warning for those.
      const isPatternOperator = [OPERATORS.CONTAINS, OPERATORS.STARTS_WITH].includes(operator);
      const hasLengthMismatch = !isPatternOperator && Boolean(value) && tokens.some((token) => String(token ?? '').length !== width);
      // TextField's `warning` prop gives the mismatch message both its visual treatment and an ARIA
      // association for free (it renders inside a `role="alert"` live region next to the input), so it
      // replaces the old second, unassociated warning <div>. The hint below stays unconditional and separate
      // (proactive guidance vs. a warning that only appears once the value is actually wrong).
      const warning = hasLengthMismatch
        ? <FormattedMessage id="ui-plugin-query-builder.marc.position.hint" values={{ width, range }} />
        : undefined;

      return (
        <div className={className}>
          {textControl({ dataTestId: `data-input-text-${testIdPostfix}`, value, warning })}
          <div className={css.marcPositionHint}>
            <FormattedMessage id="ui-plugin-query-builder.marc.position.hint" values={{ width, range }} />
          </div>
        </div>
      );
    }

    if (isInRelatedWithOptions) {
      return (
        <div className={className} data-testid={`data-input-select-multi-${testIdPostfix}`}>
          {multiSelectControl({ value, emptyMessage: multiSelectionEmptyMessage })}
          {organizationPluginButton}
        </div>
      );
    }

    if (isEqualRelatedWithOptions) {
      return (
        <div className={className}>
          {selectControl({ testId: `data-input-select-single-${testIdPostfix}`, value })}
          {organizationPluginButton}
        </div>
      );
    }

    return textControl({ dataTestId: `data-input-text-${testIdPostfix}`, value });
  };

  const numericTypeControls = () => {
    return hasSourceOrValues
      ? selectControl({ testId: 'data-input-select-numeric', value })
      : textControl({ type: 'number', value, textClass: css.NumberInput });
  };

  const booleanTypeControls = () => {
    // Localize True/False in the plugin instead of using the entity type's
    // (server-provided) boolean value labels.
    const localizedBooleanValues = (availableValues ?? []).map(opt => {
      const boolValue = opt.value === 'true' || opt.value === true;

      return {
        ...opt,
        value: boolValue,
        label: (
          <FormattedMessage
            id={boolValue ? 'ui-plugin-query-builder.options.true' : 'ui-plugin-query-builder.options.false'}
          />
        ),
      };
    });

    return (
      <div className={className}>
        {selectControl({ testId: 'data-input-select-boolType', value, values: localizedBooleanValues })}
      </div>
    );
  };

  const openUUIDTypeControls = () => {
    return isInRelatedOperator ? (
      <>
        {textAreaControl()}
        <FormattedMessage id="ui-plugin-query-builder.control.info.separateValues" />
      </>
    ) : (
      <div className={className}>
        {textControl({ dataTestId: 'data-input-text-openUUIDType', value })}
      </div>
    );
  };

  const enumTypeControls = () => {
    return isInRelatedOperator
      ? multiSelectControl({ testId: 'data-input-select-multi-arrayType', value })
      : selectControl({ testId: 'data-input-select-arrayType', value });
  };

  if (isEmptyRelatedOperator) {
    return (
      <SelectionContainer
        fieldName={fieldName}
        component={Selection}
        testId="data-input-select-booleanType"
        availableValues={staticBooleanOptions}
        onChange={(selectedValue) => onChange(JSON.parse(selectedValue), index, COLUMN_KEYS.VALUE)}
        value={value}
        {...rest}
      />
    );
  }

  switch (dataType) {
    case DATA_TYPES.StringType:
    case DATA_TYPES.ArrayType:
    case DATA_TYPES.JsonbArrayType:
      return stringTypeControls(dataType);

    case DATA_TYPES.IntegerType:
    case DATA_TYPES.NumberType:
      return numericTypeControls();

    case DATA_TYPES.BooleanType:
      return booleanTypeControls();

    case DATA_TYPES.RangedUUIDType:
      return textControl({ dataTestId: 'data-input-text-rangedUUIDType', value });

    case DATA_TYPES.StringUUIDType:
      return textControl({ dataTestId: 'data-input-text-stringUUIDType', value });

    case DATA_TYPES.DateType:
      return datePickerControl();

    case DATA_TYPES.DateTimeType:
      return dateTimePickerControl();

    case DATA_TYPES.OpenUUIDType:
      return openUUIDTypeControls();

    case DATA_TYPES.EnumType:
      return enumTypeControls();

    default:
      return textControl({ dataTestId: 'data-input-text-default', value });
  }
};

DataTypeInput.propTypes = {
  dataType: PropTypes.string,
  fieldName: PropTypes.string,
  className: PropTypes.string,
  operator: PropTypes.string,
  onChange: PropTypes.func,
  index: PropTypes.number,
  source: PropTypes.shape({
    name: PropTypes.string,
    entityTypeId: PropTypes.string,
    columnName: PropTypes.string,
  }),
  valueSourceApi: PropTypes.shape({}),
  value: PropTypes.oneOfType([
    PropTypes.string,
    PropTypes.bool,
    PropTypes.number,
    PropTypes.array,
    PropTypes.object,
  ]),
  availableValues: PropTypes.arrayOf(
    PropTypes.oneOfType([
      PropTypes.string,
      PropTypes.number,
      PropTypes.bool,
      PropTypes.object,
    ]),
  ),
  entityTypeId: PropTypes.string,
};
