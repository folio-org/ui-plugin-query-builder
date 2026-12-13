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

  return assembleMarcFieldName({
    sourcePrefix,
    tag: isLeaderTag(tag) ? MARC_LEADER_TAG : tag,
    target: MARC_TARGETS.POSITION,
    position: Number(positionFrom),
    endPosition: positionTo === '' ? undefined : Number(positionTo),
  }) ?? '';
};

export const MarcFieldControl = ({ sourcePrefix, value, onFieldChange, index }) => {
  const [draft, setDraft] = useState(() => toDraft(value));
  const [tagTouched, setTagTouched] = useState(false);
  const [tagEdited, setTagEdited] = useState(false);

  const buildFieldName = (state) => {
    if (isPositionEligibleTag(state.tag)) {
      if (state.positionFrom !== '') return buildPositionFieldName(sourcePrefix, state);

      // Start empty: the Leader has no whole-value form at all (always ''); a control field with End typed
      // but no Start yet is an incomplete range, not a whole-tag query either -- the UI is showing "Enter a
      // start position" at this point, so the field must not quietly become a different, valid query.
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

  const update = (patch) => {
    const next = { ...draft, ...patch };

    setDraft(next);
    onFieldChange(buildFieldName(next));
  };

  // Control fields (00X) have no subfields or indicators — only the tag box applies. Neither applies to the
  // Leader either (it has no tag/subfield/indicator structure at all).
  const showSubfieldAndIndicators = !isLeaderTag(draft.tag) && !isControlFieldTag(draft.tag);
  const showPositionBoxes = isPositionEligibleTag(draft.tag);

  // Flag the tag once it's full-length-but-wrong (e.g. "24a"), or once the user leaves the box holding the wrong length (e.g. "24")
  const tagInvalid = draft.tag !== '' && !/^\d{3}$/.test(draft.tag) && !isLeaderTag(draft.tag)
    && (draft.tag.length === TAG_LENGTH || tagTouched);
  const subfieldInvalid = draft.subfield.length === SUBFIELD_LENGTH && !/^[a-z0-9]$/i.test(draft.subfield);
  const indicatorInvalid = (indicator) => indicator.length === INDICATOR_LENGTH && !/^[\\a-z0-9]$/i.test(indicator);
  const positionInvalid = (position) => position !== '' && !/^\d{1,2}$/.test(position);
  const positionRangeInvalid = draft.positionTo !== '' && draft.positionFrom !== '' && Number(draft.positionTo) <= Number(draft.positionFrom);
  const positionFromInvalid = positionInvalid(draft.positionFrom);
  const positionToError = positionInvalid(draft.positionTo)
    ? <FormattedMessage id="ui-plugin-query-builder.marc.validation.position" />
    : (positionRangeInvalid && <FormattedMessage id="ui-plugin-query-builder.marc.validation.positionRange" />);
  const positionStartMissing = draft.positionFrom === '' && draft.positionTo !== '';
  const positionFromError = positionFromInvalid
    ? <FormattedMessage id="ui-plugin-query-builder.marc.validation.position" />
    : (positionStartMissing && <FormattedMessage id="ui-plugin-query-builder.marc.validation.positionStart" />);

  return (
    <div className={css.marcFieldControl} data-testid={`marc-field-${index}`}>
      <div className={css.tagInput}>
        <TextField
          label={<FormattedMessage id="ui-plugin-query-builder.marc.tag" />}
          value={draft.tag}
          onChange={(e) => {
            setTagEdited(true);
            update({ tag: e.target.value.trim() });
          }}
          onFocus={() => setTagTouched(false)}
          onBlur={() => {
            setTagTouched(true);
            setTagEdited(false);

            if (isLeaderTag(draft.tag) && draft.tag !== 'LDR') {
              update({ tag: 'LDR', positionFrom: '', positionTo: '' });
            } else if (tagEdited && (draft.positionFrom !== '' || draft.positionTo !== '')) {
              update({ positionFrom: '', positionTo: '' });
            }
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
              onChange={(e) => update({ positionFrom: e.target.value.trim() })}
              onBlur={() => update({ positionFrom: padPosition(draft.positionFrom) })}
              error={positionFromError}
              maxLength={POSITION_LENGTH}
              // Only the Leader has no whole-value form at all, so Start is only ever truly required there —
              // a control field (006/007/008) with Start left blank still falls back to a valid whole-tag query.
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
              onChange={(e) => update({ positionTo: e.target.value.trim() })}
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
