import { Loading } from '@folio/stripes/components';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { COLUMN_KEYS } from '../../../constants/columnKeys';
import { DATA_TYPES } from '../../../constants/dataTypes';
import { BOOLEAN_OPERATORS, OPERATORS } from '../../../constants/operators';
import { RootContext } from '../../../context/RootContext';
import useTenantTimezone from '../../../hooks/useTenantTimezone';
import { findLabelByValue } from '../../ResultViewer/utils';
import {
  booleanOptions,
  getFieldOptions,
  getOperatorOptions,
  hasValueOptions,
  REPEATABLE_FIELD_DELIMITER,
  sourceTemplate,
} from './selectOptions';
import {
  getMarcColumnLabel,
  isMarcFieldName,
  isMarcPositionTarget,
  MARC_VALUE_DATA_TYPE,
} from './marcFields';
import { getBooleanOperatorLabel, getOperatorSymbol } from './operatorLabels';
import upgradeInitialValues from './upgradeInitialValues';
import { valueBuilder } from './valueBuilder';

export const DEFAULT_PREVIEW_INTERVAL = 3000;

const getLabeledValue = (value, ...optionSets) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (value === '') {
    return '';
  }

  if (Array.isArray(value)) {
    return value;
  }

  const matchedOption = optionSets
    .flat()
    .find(option => option?.value === value);

  return matchedOption ? matchedOption.label : value;
};

// Normalizes a boolean field's value to a real boolean so valueBuilder can localize it.
// The value can arrive as a boolean, the string 'true'/'false', or the field's
// server-provided label (e.g. 'True') when the query is derived from a saved fqlQuery.
const normalizeBooleanValue = (value, options) => {
  if (value === '' || value === undefined || value === null) {
    return value;
  }

  const matched = (options ?? []).find(option => (
    option?.value === value || String(option?.value) === String(value) || option?.label === value
  ));

  if (matched) {
    return matched.value === true || matched.value === 'true';
  }

  return value === true || value === 'true';
};

export const getQueryStr = (rows, fieldOptions, intl, timezone, getDataOptions) => {
  // The query is built in logical order (field operator value); RTL display is
  // handled by the document direction and the browser's native bidi algorithm,
  // not by rewriting the string.
  return rows.reduce((str, row, index) => {
    const bool = row[COLUMN_KEYS.BOOLEAN].current;
    const field = row[COLUMN_KEYS.FIELD].current;
    const operator = row[COLUMN_KEYS.OPERATOR].current;
    const value = row[COLUMN_KEYS.VALUE].current;

    // Only render a condition once it has both a field and an operator. While a row is still being built —
    // e.g. a MARC field whose tag isn't valid yet (field is ''), or a field with no operator chosen — skip
    // its piece so the string never shows a fragment like "( value)" or "(field value)". Other rows are kept.
    if (!field || !operator) {
      return str;
    }

    const dataType = fieldOptions.find(o => o.value === field)?.dataType;
    // Boolean fields — and the "is null/empty" operator, which uses a True/False value
    // regardless of field type — carry a boolean value. Normalize it to a real boolean
    // so valueBuilder can localize True/False.
    const isBooleanValued = dataType === DATA_TYPES.BooleanType || operator === OPERATORS.EMPTY;
    const labeledValue = isBooleanValued
      ? normalizeBooleanValue(value, row[COLUMN_KEYS.VALUE].options)
      : getLabeledValue(value, row[COLUMN_KEYS.VALUE].options, getDataOptions(field));
    const builtValue = valueBuilder({ value: labeledValue, field, operator, fieldOptions, intl, timezone });

    // MARC fields aren't in fieldOptions, so use their human-readable label (e.g. "MARC 245$a") instead of
    // letting the lookup fall back to the raw field name.
    const fieldLabel = isMarcFieldName(field)
      ? getMarcColumnLabel(field)
      : findLabelByValue(row[COLUMN_KEYS.FIELD], field);
    const operatorLabel = getOperatorSymbol(operator, intl);
    const queryPiece = `(${fieldLabel} ${operatorLabel} ${builtValue})`;

    // if there is a boolean operator and it's not the first row - add it to the query
    if (bool && index > 0) {
      str += ` ${getBooleanOperatorLabel(bool, intl)} ${queryPiece}`;
    } else {
      str += queryPiece;
    }

    return str;
  }, '');
};

export const isQueryValid = (source) => {
  const isValueValid = (value) => {
    if (Array.isArray(value)) {
      return value.length > 0;
    }

    if (typeof value === 'boolean') {
      return true;
    }

    return Boolean(value);
  };

  return source.length > 0 && source.every(item => item[COLUMN_KEYS.FIELD].current
    && item[COLUMN_KEYS.OPERATOR].current
    && isValueValid(item[COLUMN_KEYS.VALUE].current));
};

export const getTransformedValue = (val) => {
  // cover the case when user types comma-separated values instead multi-select
  if (typeof val === 'string') {
    return val.split(',').map(item => item.trim());
  }

  if (Array.isArray(val)) {
    // when using multi-select - 'item.value'
    // for initial value case = just 'item'
    return val.map((item) => item?.value || item);
  }

  return val;
};

const unescapeRegex = (value) => {
  // remove leading '^' and trailing '/' from regex
  const cleanerRegex = /((^\^?)|(\/$))/g;

  // + remove escaped characters
  return value?.replace(cleanerRegex, '').replace(/\\(.)/g, '$1');
};

// The UI always displays/stores a blank MARC byte as '\', matching the indicator-blank convention elsewhere
// in this file. The backend expects a literal '#' per blank byte instead. These two helpers convert a MARC
// position field's value between the two forms, leaving a non-string/array value (and every other field)
// untouched. The value can be a plain string or (for a saved/loaded in/nin row) an array of strings.
const toPositionStorageValue = (value) => {
  if (typeof value === 'string') {
    return value.replace(/\\/g, '#');
  }

  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === 'string' ? item.replace(/\\/g, '#') : item));
  }

  return value;
};

const toPositionDisplayValue = (value) => {
  if (typeof value === 'string') {
    return value.replace(/#/g, '\\');
  }

  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === 'string' ? item.replace(/#/g, '\\') : item));
  }

  return value;
};

const getQueryOperand = (item) => {
  let queryOperand = {};

  const field = item.field.current;
  const operator = item.operator.current;
  const value = isMarcPositionTarget(field) ? toPositionStorageValue(item.value.current) : item.value.current;

  switch (operator) {
    case OPERATORS.EQUAL:
      queryOperand = { [field]: { $eq: value } };
      break;
    case OPERATORS.NOT_EQUAL:
      queryOperand = { [field]: { $ne: value } };
      break;
    case OPERATORS.GREATER_THAN:
      queryOperand = { [field]: { $gt: value } };
      break;
    case OPERATORS.GREATER_THAN_OR_EQUAL:
      queryOperand = { [field]: { $gte: value } };
      break;
    case OPERATORS.LESS_THAN:
      queryOperand = { [field]: { $lt: value } };
      break;
    case OPERATORS.LESS_THAN_OR_EQUAL:
      queryOperand = { [field]: { $lte: value } };
      break;
    case OPERATORS.IN:
      queryOperand = { [field]: { $in: getTransformedValue(value) } };
      break;
    case OPERATORS.NOT_IN:
      queryOperand = { [field]: { $nin: getTransformedValue(value) } };
      break;
    case OPERATORS.STARTS_WITH:
      queryOperand = { [field]: { $starts_with: value } };
      break;
    case OPERATORS.CONTAINS:
      queryOperand = { [field]: { $contains: value } };
      break;
    case OPERATORS.NOT_CONTAINS:
      queryOperand = { [field]: { $not_contains: value } };
      break;
    case OPERATORS.EMPTY:
      queryOperand = { [field]: { $empty: value } };
      break;
    default:
      break;
  }

  return queryOperand;
};

export const sourceToFqlQuery = (source) => {
  const query = {};
  // A temporary solution to searching for the first operand and its operator, since we only support one at the moment.
  const firstOperand = source.find(item => Boolean(item.boolean.current));
  const boolOperator = firstOperand?.boolean.current;
  const queryOperands = source.map(getQueryOperand);

  if (boolOperator) {
    query[boolOperator] = queryOperands;
  } else {
    return queryOperands[0];
  }

  return query;
};

const getSourceFields = (field) => ({
  $eq: (value) => ({ operator: OPERATORS.EQUAL, value }),
  $ne: (value) => ({ operator: OPERATORS.NOT_EQUAL, value }),
  $gt: (value) => ({ operator: OPERATORS.GREATER_THAN, value }),
  $lt: (value) => ({ operator: OPERATORS.LESS_THAN, value }),
  $gte: (value) => ({ operator: OPERATORS.GREATER_THAN_OR_EQUAL, value }),
  $lte: (value) => ({ operator: OPERATORS.LESS_THAN_OR_EQUAL, value }),
  $in: (value) => ({ operator: OPERATORS.IN, value }),
  $nin: (value) => ({ operator: OPERATORS.NOT_IN, value }),
  $starts_with: (value) => ({ operator: OPERATORS.STARTS_WITH, value }),
  $contains: (value) => ({ operator: OPERATORS.CONTAINS, value }),
  $empty: (value) => ({ operator: OPERATORS.EMPTY, value }),
  // should be removed after implementation of https://folio-org.atlassian.net/browse/MODFQMMGR-614
  $regex: (value) => {
    return value?.includes('^')
      ? { operator: OPERATORS.STARTS_WITH, value: unescapeRegex(value) }
      : { operator: OPERATORS.CONTAINS, value: unescapeRegex(value) };
  },
}[field]);

const createDeletedFieldResponse = (boolean, fieldOptions) => {
  const defaultItem = fieldOptions[0];

  return {
    boolean: { options: booleanOptions, current: boolean },
    field: { options: fieldOptions, dataType: defaultItem?.dataType },
    operator: { current: '' },
    value: { current: '' },
    deleted: true,
  };
};

const formatArrayValue = (value, hasSourceOrValues, possibleValues) => {
  if (!hasSourceOrValues || !Array.isArray(possibleValues)) {
    return value;
  }

  return value.map(val => {
    const found = possibleValues?.find(param => param.value === val);

    // If not found, create an object with value and label to maintain consistent format
    return found || { value: val, label: val };
  });
};

const formatSingleValue = (value, possibleValues, preserveQueryValue) => {
  if (!Array.isArray(possibleValues)) {
    return undefined;
  }

  const key = preserveQueryValue ? 'value' : 'label';

  return possibleValues?.find(param => param.value === value)?.[key];
};

// Fields backed by a source or value API resolve their ids to labels through the value-options cache.
// $empty's value is the True/False "is empty" flag, not a lookup id - never fetch for it,
// or a non-resolving id (e.g. `true`) would refetch on every render (infinite request loop).
const needsValueFetch = (fieldItem, operator) => (
  Boolean(fieldItem?.source || fieldItem?.valueSourceApi) && operator !== OPERATORS.EMPTY
);

const parseQueryItem = (item, boolean) => {
  const [field, query] = Object.entries(item)[0];
  const fqlOperator = Object.keys(query)[0];
  const { operator, value } = getSourceFields(fqlOperator)?.(query[fqlOperator]) || {};

  return { field, operator, value, boolean };
};

// Resolves value options for every source-backed field in the query up front: one request per field,
// carrying the ids of all rows that use it. Fetching row by row let a later row be handed an earlier
// row's still-pending fetch (which never contained the later row's ids), so it rendered raw ids.
const fetchValueOptions = async ({
  parsedItems,
  fieldOptions,
  getDataOptionsWithFetching,
  originalEntityTypeId,
}) => {
  const requestsByField = new Map();

  parsedItems.forEach(({ field, operator, value }) => {
    const fieldItem = fieldOptions.find(f => f.value === field);

    if (!operator || !needsValueFetch(fieldItem, operator)) {
      return;
    }

    const request = requestsByField.get(field) ?? { fieldItem, ids: new Set() };

    (Array.isArray(value) ? value : [value]).forEach((id) => request.ids.add(id));
    requestsByField.set(field, request);
  });

  const resolved = await Promise.all(
    Array.from(requestsByField, async ([field, { fieldItem, ids }]) => {
      const options = await getDataOptionsWithFetching(
        field,
        fieldItem.source,
        '',
        Array.from(ids),
        originalEntityTypeId,
        fieldItem.valueSourceApi,
      );

      return [field, options];
    }),
  );

  return new Map(resolved);
};

const getFormattedSourceField = ({
  parsedItem,
  intl,
  fieldOptions,
  fetchedValueOptions,
  preserveQueryValue, // for enum values, preserves the value (used for initial value handling in QB)
}) => {
  const { field, operator, value, boolean } = parsedItem;

  if (!operator) {
    return null;
  }

  const fieldItem = fieldOptions.find(f => f.value === field);

  // MARC fields aren't in fieldOptions (not enumerable). Recognize the field name, repopulate MARC mode, and
  // attach the MARC operator set.
  if (!fieldItem && isMarcFieldName(field)) {
    return {
      boolean: { options: booleanOptions, current: boolean },
      field: { options: fieldOptions, current: field, isMarc: true, dataType: MARC_VALUE_DATA_TYPE },
      operator: {
        dataType: MARC_VALUE_DATA_TYPE,
        options: getOperatorOptions({ dataType: DATA_TYPES.MarcType, fieldName: field, intl }),
        current: operator,
      },
      value: { current: isMarcPositionTarget(field) ? toPositionDisplayValue(value) : value, options: undefined },
    };
  }

  // Exceptional case, when queried field was deleted
  if (!fieldItem) {
    return createDeletedFieldResponse(boolean, fieldOptions);
  }

  const { dataType, values, source, valueSourceApi } = fieldItem;
  const hasSourceOrValues = hasValueOptions(fieldItem);

  const possibleValues = needsValueFetch(fieldItem, operator)
    ? fetchedValueOptions.get(field)
    : values;

  const formattedValue = Array.isArray(value)
    ? formatArrayValue(value, hasSourceOrValues, possibleValues)
    : formatSingleValue(value, possibleValues, preserveQueryValue);

  return {
    boolean: { options: booleanOptions, current: boolean },
    field: { options: fieldOptions, current: field, dataType },
    operator: {
      dataType,
      options: getOperatorOptions({
        dataType,
        itemDataType: fieldItem.itemDataType,
        hasSourceOrValues,
        isFromNestedField: fieldItem.value.includes(REPEATABLE_FIELD_DELIMITER),
        fieldName: fieldItem.value,
        intl,
      }),
      current: operator,
    },
    value: {
      current: formattedValue || value,
      source,
      valueSourceApi,
      options: values,
    },
  };
};

export const fqlQueryToSource = async ({
  initialValues,
  fieldOptions,
  intl,
  getDataOptionsWithFetching,
  preserveQueryValue,
  originalEntityTypeId,
}) => {
  if (!fieldOptions?.length || !Object.keys(initialValues).length) return [];

  const key = Object.keys(initialValues)[0];
  // handle case when query contains boolean operators (AND, OR, etc.)
  const hasBooleanOperator = Object.values(BOOLEAN_OPERATORS).includes(key);

  const parsedItems = hasBooleanOperator
    ? initialValues[key].map((item) => parseQueryItem(item, key))
    : [parseQueryItem(initialValues, '')];

  const fetchedValueOptions = await fetchValueOptions({
    parsedItems,
    fieldOptions,
    getDataOptionsWithFetching,
    originalEntityTypeId,
  });

  const formattedSource = parsedItems.map((parsedItem) => getFormattedSourceField({
    parsedItem,
    intl,
    fieldOptions,
    fetchedValueOptions,
    preserveQueryValue,
  }));

  if (!hasBooleanOperator) {
    return formattedSource;
  }

  // Filter out deleted fields and unsupported operators (null)
  return formattedSource.filter((formattedItem) => formattedItem && !formattedItem.deleted);
};

export const getSourceValue = ({
  initialValues,
  fieldOptions,
  intl,
  getDataOptionsWithFetching,
  preserveQueryValue = true,
  originalEntityTypeId,
}) => {
  // if initial value provided, and it has some items, fill the source with it
  const hasInitialValues = Object
    .values(initialValues ?? {})
    .some(val => (Array.isArray(val) ? val.length > 0 : Object.keys(val).length > 0));

  if (hasInitialValues) {
    return fqlQueryToSource({
      initialValues,
      fieldOptions,
      intl,
      getDataOptionsWithFetching,
      preserveQueryValue,
      originalEntityTypeId,
    });
  }

  return [sourceTemplate(fieldOptions)];
};

export const findMissingValues = (
  mainArray,
  secondaryArray,
) => {
  const mainValues = new Set(mainArray?.map((item) => item.value));

  const missingValues = [];

  for (const secondaryItem of secondaryArray) {
    const currentValue = secondaryItem.field.current;

    // MARC fields aren't in fieldOptions by design, so don't treat them as deleted/missing.
    if (currentValue && !mainValues.has(currentValue) && !isMarcFieldName(currentValue)) {
      missingValues.push(currentValue);
    }
  }

  return missingValues;
};

// query can be passed in as source array or as a plain fqlQuery object
export const useQueryStr = (entityType, { source, fqlQuery }) => {
  const intl = useIntl();
  const { tenantTimezone: timezone } = useTenantTimezone();
  const { getDataOptions, getDataOptionsWithFetching } = useContext(RootContext);

  const [rows, setRows] = useState(null); // null is initial before we've set anything; displays loader

  const fieldOptions = useMemo(() => getFieldOptions(entityType?.columns), [entityType]);

  // Key the resolution on the query's content, not its identity, so a host that re-derives an equal
  // fqlQuery object on every render doesn't restart the fetch and flash the loader.
  const fqlQueryKey = useMemo(() => (fqlQuery ? JSON.stringify(fqlQuery) : ''), [fqlQuery]);

  // The cache getter changes identity on every cache write (when a fetch starts and again when it settles).
  // Reading it through a ref keeps those writes from re-running the resolution below, which used to launch
  // overlapping runs that each published a partially-resolved query (raw ids flashing before labels).
  const getDataOptionsWithFetchingRef = useRef(getDataOptionsWithFetching);

  // Assigned in an effect rather than during render so a discarded render can't leave a stale getter behind.
  // Effects run in declaration order, so the resolution effect below always reads the getter from its own commit.
  useEffect(() => {
    getDataOptionsWithFetchingRef.current = getDataOptionsWithFetching;
  });

  // there are async calls within getSourceValue, so we must use an effect :(
  useEffect(() => {
    let isCurrentRun = true;

    const calculateRows = async () => {
      if (source?.length) {
        setRows(source);

        return;
      }

      if (fqlQuery) {
        // Entity type must be present so options can be fetched using the entity type's id
        if (!entityType?.id) {
          setRows(null);

          return;
        }

        // Show the loader until every id in the query is resolved, then publish the final string once.
        setRows(null);

        const upgraded = upgradeInitialValues(fqlQuery, entityType);
        const resolvedRows = await getSourceValue({
          initialValues: upgraded,
          fieldOptions,
          intl,
          getDataOptionsWithFetching: getDataOptionsWithFetchingRef.current,
          preserveQueryValue: false, // pretty print
          originalEntityTypeId: entityType.id,
        });

        // A newer query or entity type superseded this run while it was fetching - drop its result.
        if (isCurrentRun) {
          setRows(resolvedRows);
        }

        return;
      }

      setRows([]);
    };

    // Resolution only throws on malformed input. Publish an empty query in that case rather than leaving
    // the loader up for good.
    calculateRows().catch(() => {
      if (isCurrentRun) {
        setRows([]);
      }
    });

    return () => {
      isCurrentRun = false;
    };
  }, [source, fqlQueryKey, fieldOptions, intl, entityType?.id]);

  return useMemo(() => {
    if (rows === null) {
      return <Loading />;
    } else {
      return getQueryStr(rows, fieldOptions, intl, timezone, getDataOptions);
    }
  }, [rows, fieldOptions, intl, timezone, getDataOptions]);
};
