import { OPERATORS, getDiscreteOrTextOperators } from '../../../constants/operators';
import { isMarcFieldName, isMarcIndicatorTarget, isMarcPositionTarget, getMarcPositionWidth } from './marcFields';

const RANGE_POSITION_OPERATORS = [
  OPERATORS.EQUAL, OPERATORS.NOT_EQUAL, OPERATORS.IN, OPERATORS.NOT_IN,
  OPERATORS.CONTAINS, OPERATORS.STARTS_WITH, OPERATORS.EMPTY,
];

// Operator set for a MARC field, derived from its name. A single-position (width 1) target holds a byte value
// from the field, an indicator target holds a coded value (blank or 0-9), so both behave like discrete/fixed
// fields -- eq/ne/in/nin/empty; a subfield or whole-tag target is free text -- eq/ne/contains/starts_with/empty;
// a position range (width > 1) gets both discrete and free-text operators -- eq/ne/in/nin/contains/starts_with/
// empty. (Indicators drop empty: a coded position is never absent; position and subfield/tag targets keep it.)
export const getMarcOperators = (fieldName) => {
  // No valid field yet (the MARC control emits '' while the tag is incomplete/invalid): no operators, which
  // collapses both the operator and value cells until a complete field name is built.
  if (!isMarcFieldName(fieldName)) return [];

  if (isMarcPositionTarget(fieldName)) {
    // The backend rejects contains/starts_with only for a single position (width 1); a range (width > 1)
    // allows them (mod-fqm-manager FqlToSqlConverterService#positionValueField).
    return getMarcPositionWidth(fieldName) > 1 ? RANGE_POSITION_OPERATORS : getDiscreteOrTextOperators(true);
  }

  const isIndicatorTarget = isMarcIndicatorTarget(fieldName);
  const operators = getDiscreteOrTextOperators(isIndicatorTarget);

  return isIndicatorTarget ? operators.filter((operator) => operator !== OPERATORS.EMPTY) : operators;
};
