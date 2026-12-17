import { useState } from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage } from 'react-intl';
import { TextField } from '@folio/stripes/components';

import {
  assembleMarcFieldName,
  parseMarcFieldName,
  isControlFieldTag,
  isLeaderTag,
  isPositionEligibleTag,
  MARC_TARGETS,
  MARC_BLANK_INDICATOR,
  MARC_LEADER_TAG,
  MARC_LEADER_MAX_POSITION,
} from '../../helpers/marcFields';
import css from './MarcFieldControl.css';

const TAG_LENGTH = 3;
const SUBFIELD_LENGTH = 1;
const INDICATOR_LENGTH = 1;
const POSITION_LENGTH = 2;

const BLANK_DISPLAY = '\\';
const toIndicatorDisplay = (token) => (token === MARC_BLANK_INDICATOR ? BLANK_DISPLAY : token ?? '');
const toIndicatorToken = (display) => (display === BLANK_DISPLAY ? MARC_BLANK_INDICATOR : display);
const toPositionDisplay = (n) => String(n).padStart(POSITION_LENGTH, '0');
const padPosition = (value) => (/^\d$/.test(value) ? value.padStart(POSITION_LENGTH, '0') : value);

const isReversedRange = ({ positionFrom, positionTo }) => (
  positionFrom !== '' && positionTo !== '' && Number(positionTo) < Number(positionFrom)
);

// The position box being typed into, while it still has room for another digit.
const isHalfTyped = (state, box) => box !== null && state[box].length < POSITION_LENGTH;

const toDraft = (fieldName) => {
  const parsed = parseMarcFieldName(fieldName);
  const isPositionTarget = parsed?.target === MARC_TARGETS.POSITION;

  return {
    tag: isLeaderTag(parsed?.tag) ? 'LDR' : (parsed?.tag ?? ''),
    subfield: parsed?.subfield ?? '',
    ind1: toIndicatorDisplay(parsed?.ind1),
    ind2: toIndicatorDisplay(parsed?.ind2),
    positionFrom: isPositionTarget ? toPositionDisplay(parsed.position) : '',
    positionTo: isPositionTarget && parsed.endPosition !== parsed.position ? toPositionDisplay(parsed.endPosition) : '',
  };
};

const buildPositionFieldName = (sourcePrefix, { tag, positionFrom, positionTo }) => {
  if (!/^\d{1,2}$/.test(positionFrom)) return '';

  // An end equal to the start is the single position.
  const isRange = positionTo !== '' && Number(positionTo) !== Number(positionFrom);

  return assembleMarcFieldName({
    sourcePrefix,
    tag: isLeaderTag(tag) ? MARC_LEADER_TAG : tag,
    target: MARC_TARGETS.POSITION,
    position: Number(positionFrom),
    endPosition: isRange ? Number(positionTo) : undefined,
  }) ?? '';
};

const getPositionErrorId = (tag, position) => {
  if (position === '') return null;

  const isNumber = /^\d{1,2}$/.test(position);

  if (isLeaderTag(tag)) {
    return isNumber && Number(position) <= MARC_LEADER_MAX_POSITION
      ? null
      : 'ui-plugin-query-builder.marc.validation.leaderPosition';
  }

  return isNumber ? null : 'ui-plugin-query-builder.marc.validation.position';
};

export const MarcFieldControl = ({ sourcePrefix, value, onFieldChange, index }) => {
  const [draft, setDraft] = useState(() => toDraft(value));
  const [tagTouched, setTagTouched] = useState(false);
  const [typingPosition, setTypingPosition] = useState(null);

  const buildFieldName = (state) => {
    if (isPositionEligibleTag(state.tag)) {
      if (state.positionFrom !== '') return buildPositionFieldName(sourcePrefix, state);
      if (isLeaderTag(state.tag) || state.positionTo !== '') return '';
    }

    return assembleMarcFieldName({
      sourcePrefix,
      tag: state.tag,
      target: !isControlFieldTag(state.tag) && state.subfield ? MARC_TARGETS.SUBFIELD : MARC_TARGETS.TAG,
      subfield: state.subfield,
      ind1: toIndicatorToken(state.ind1),
      ind2: toIndicatorToken(state.ind2),
    }) ?? '';
  };

  const update = (patch, typedPosition = null) => {
    const next = { ...draft, ...patch };

    setDraft(next);
    setTypingPosition(typedPosition);

    // "0" on the way to "05" reads as a reversed range. Keep the last field name until the second digit or a blur,
    // so the operator and value cells don't disappear in between.
    if (typedPosition === 'positionTo' && isHalfTyped(next, typedPosition) && isReversedRange(next)) return;

    onFieldChange(buildFieldName(next));
  };

  // Subfield and indicator boxes belong to data fields, so they go as soon as the tag can't be one: at the first
  // letter (the Leader is typed as "LDR", in any case) and on a control field (00X), which has neither.
  const showSubfieldAndIndicators = /^\d*$/.test(draft.tag) && !isControlFieldTag(draft.tag);
  const showPositionBoxes = isPositionEligibleTag(draft.tag);

  // Flag the tag once it's full-length-but-wrong (e.g. "24a"), or once the user leaves the box holding the wrong length (e.g. "24")
  const tagInvalid = draft.tag !== '' && !/^\d{3}$/.test(draft.tag) && !isLeaderTag(draft.tag)
    && (draft.tag.length === TAG_LENGTH || tagTouched);
  const subfieldInvalid = draft.subfield.length === SUBFIELD_LENGTH && !/^[a-z0-9]$/i.test(draft.subfield);
  const indicatorInvalid = (indicator) => indicator.length === INDICATOR_LENGTH && !/^[\\a-z0-9]$/i.test(indicator);
  // Errors about the two boxes together wait until the one being typed into is finished.
  const isEntryFinished = !isHalfTyped(draft, typingPosition);
  const positionRangeInvalid = isEntryFinished && isReversedRange(draft);
  const positionStartMissing = isEntryFinished && draft.positionFrom === '' && draft.positionTo !== '';
  const positionFromErrorId = getPositionErrorId(draft.tag, draft.positionFrom)
    ?? (positionStartMissing ? 'ui-plugin-query-builder.marc.validation.positionStart' : null);
  const positionToErrorId = getPositionErrorId(draft.tag, draft.positionTo)
    ?? (positionRangeInvalid ? 'ui-plugin-query-builder.marc.validation.positionRange' : null);
  const positionFromError = positionFromErrorId && <FormattedMessage id={positionFromErrorId} />;
  const positionToError = positionToErrorId && (
    <FormattedMessage id={positionToErrorId} values={{ start: padPosition(draft.positionFrom) }} />
  );

  return (
    <div className={css.marcFieldControl} data-testid={`marc-field-${index}`}>
      <div className={css.tagInput}>
        <TextField
          label={<FormattedMessage id="ui-plugin-query-builder.marc.tag" />}
          value={draft.tag}
          // A position only means something on the tag it was entered for, so any change to the tag clears it.
          onChange={(e) => update({ tag: e.target.value.trim(), positionFrom: '', positionTo: '' })}
          onFocus={() => setTagTouched(false)}
          onBlur={() => {
            setTagTouched(true);

            if (isLeaderTag(draft.tag) && draft.tag !== 'LDR') update({ tag: 'LDR' });
          }}
          error={tagInvalid && <FormattedMessage id="ui-plugin-query-builder.marc.validation.tag" />}
          maxLength={TAG_LENGTH}
          required
          marginBottom0
          hasClearIcon={false}
          data-testid={`marc-tag-${index}`}
        />
      </div>

      {showPositionBoxes && (
        <>
          <div className={css.positionInput}>
            <TextField
              label={<FormattedMessage id="ui-plugin-query-builder.marc.position.start" />}
              value={draft.positionFrom}
              onChange={(e) => update({ positionFrom: e.target.value.trim() }, 'positionFrom')}
              onBlur={() => update({ positionFrom: padPosition(draft.positionFrom) })}
              error={positionFromError}
              maxLength={POSITION_LENGTH}
              required={isLeaderTag(draft.tag)}
              marginBottom0
              hasClearIcon={false}
              data-testid={`marc-position-from-${index}`}
            />
          </div>
          <div className={css.positionInput}>
            <TextField
              label={<FormattedMessage id="ui-plugin-query-builder.marc.position.end" />}
              value={draft.positionTo}
              onChange={(e) => update({ positionTo: e.target.value.trim() }, 'positionTo')}
              onBlur={() => update({ positionTo: padPosition(draft.positionTo) })}
              error={positionToError}
              maxLength={POSITION_LENGTH}
              marginBottom0
              hasClearIcon={false}
              data-testid={`marc-position-to-${index}`}
            />
          </div>
        </>
      )}

      {showSubfieldAndIndicators && (
        <>
          <div className={css.indicatorInput}>
            <TextField
              label={<FormattedMessage id="ui-plugin-query-builder.marc.ind1Filter" />}
              value={draft.ind1}
              onChange={(e) => update({ ind1: e.target.value })}
              onFocus={(e) => e.target.select()}
              error={indicatorInvalid(draft.ind1) && <FormattedMessage id="ui-plugin-query-builder.marc.validation.indicator" />}
              maxLength={INDICATOR_LENGTH}
              marginBottom0
              hasClearIcon={false}
              data-testid={`marc-ind1-${index}`}
            />
          </div>
          <div className={css.indicatorInput}>
            <TextField
              label={<FormattedMessage id="ui-plugin-query-builder.marc.ind2Filter" />}
              value={draft.ind2}
              onChange={(e) => update({ ind2: e.target.value })}
              onFocus={(e) => e.target.select()}
              error={indicatorInvalid(draft.ind2) && <FormattedMessage id="ui-plugin-query-builder.marc.validation.indicator" />}
              maxLength={INDICATOR_LENGTH}
              marginBottom0
              hasClearIcon={false}
              data-testid={`marc-ind2-${index}`}
            />
          </div>
          <div className={css.subfieldInput}>
            <TextField
              label={<FormattedMessage id="ui-plugin-query-builder.marc.subfield" />}
              value={draft.subfield}
              onChange={(e) => update({ subfield: e.target.value.trim() })}
              error={subfieldInvalid && <FormattedMessage id="ui-plugin-query-builder.marc.validation.subfield" />}
              maxLength={SUBFIELD_LENGTH}
              marginBottom0
              hasClearIcon={false}
              data-testid={`marc-subfield-${index}`}
            />
          </div>
        </>
      )}
    </div>
  );
};

MarcFieldControl.propTypes = {
  sourcePrefix: PropTypes.string,
  value: PropTypes.string,
  onFieldChange: PropTypes.func.isRequired,
  index: PropTypes.number,
};

MarcFieldControl.defaultProps = {
  sourcePrefix: '',
  value: '',
};
