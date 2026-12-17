import { OPERATORS } from '../../../constants/operators';
import {
  getMarcPositionRangeLabel,
  getMarcPositionWidth,
  isMarcPositionTarget,
  MARC_POSITION_CONTROL_TAGS,
  MARC_TARGETS,
  parseMarcFieldName,
} from './marcFields';

// In the Leader and in 006/007/008 only a backslash means a blank. A space is invisible (and gets trimmed) and a #
// would mean a blank in some places but a literal character in others, so neither is accepted.
const NOT_A_BLANK = /[\s#]/;

const EXACT_LENGTH_OPERATORS = new Set([OPERATORS.EQUAL, OPERATORS.NOT_EQUAL, OPERATORS.IN, OPERATORS.NOT_IN]);
const LIST_OPERATORS = new Set([OPERATORS.IN, OPERATORS.NOT_IN]);
const PATTERN_OPERATORS = new Set([OPERATORS.CONTAINS, OPERATORS.STARTS_WITH]);

const MESSAGE_PREFIX = 'ui-plugin-query-builder.marc';

const isWholeBlankField = (fieldName) => {
  const parsed = parseMarcFieldName(fieldName);

  return parsed?.target === MARC_TARGETS.TAG && MARC_POSITION_CONTROL_TAGS.includes(parsed.tag);
};

const isBlankField = (fieldName) => isMarcPositionTarget(fieldName) || isWholeBlankField(fieldName);

const isEmptyValue = (value) => (
  value === '' || value === undefined || value === null || (Array.isArray(value) && value.length === 0)
);

// The individual values a condition compares against: an in/nin list is comma-separated (and each item trimmed),
// anything else is a single value, even if it contains a comma.
const toTokens = (operator, value) => {
  if (Array.isArray(value)) return value.map((item) => String(item?.value ?? item ?? ''));

  const text = String(value);

  return LIST_OPERATORS.has(operator) ? text.split(',').map((item) => item.trim()) : [text];
};

/**
 * The reminder shown under the value box of a Leader or 006/007/008 condition, as { id, values }, or null for
 * any other field.
 */
export const getMarcValueHint = ({ fieldName, operator }) => {
  if (isMarcPositionTarget(fieldName)) {
    const values = { width: getMarcPositionWidth(fieldName), range: getMarcPositionRangeLabel(fieldName) };

    return {
      id: PATTERN_OPERATORS.has(operator) ? `${MESSAGE_PREFIX}.position.hintPattern` : `${MESSAGE_PREFIX}.position.hint`,
      values,
    };
  }

  return isWholeBlankField(fieldName) ? { id: `${MESSAGE_PREFIX}.blank.hint` } : null;
};

/**
 * What is wrong with the value of a Leader or 006/007/008 condition, or null when it is fine (or nothing has been
 * entered yet). The message is always the field's hint. Any error blocks the query. Not applied to is-empty.
 */
export const getMarcValueError = ({ fieldName, operator, value }) => {
  if (operator === OPERATORS.EMPTY || !isBlankField(fieldName) || isEmptyValue(value)) return null;

  const tokens = toTokens(operator, value);

  if (tokens.some((token) => NOT_A_BLANK.test(token))) {
    return { ...getMarcValueHint({ fieldName, operator }), isImmediate: true };
  }

  if (!isMarcPositionTarget(fieldName)) return null;

  const width = getMarcPositionWidth(fieldName);
  const isExactMismatch = EXACT_LENGTH_OPERATORS.has(operator) && tokens.some((token) => token.length !== width);
  const isPatternMismatch = PATTERN_OPERATORS.has(operator) && tokens.some((token) => token.length > width);

  if (isExactMismatch || isPatternMismatch) return getMarcValueHint({ fieldName, operator });

  return null;
};
