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

// A tag is exactly 3 digits; a subfield and an indicator are each exactly 1 character. A byte position is 1 or 2
// digits. Used for the input maxLength and to gate validation (see tagInvalid/subfieldInvalid/indicatorInvalid/
// positionInvalid below).
const TAG_LENGTH = 3;
const SUBFIELD_LENGTH = 1;
const INDICATOR_LENGTH = 1;
const POSITION_LENGTH = 2;

const BLANK_DISPLAY = '\\';
const toIndicatorDisplay = (token) => (token === MARC_BLANK_INDICATOR ? BLANK_DISPLAY : token ?? '');
const toIndicatorToken = (display) => (display === BLANK_DISPLAY ? MARC_BLANK_INDICATOR : display);

// Formats a position number as a 2-digit display string ('06'), for round-tripping into the Start/End boxes.
const toPositionDisplay = (n) => String(n).padStart(POSITION_LENGTH, '0');

// Zero-pads a lone digit typed into a position box once the user leaves it ('6' -> '06'); anything else (empty,
// already 2 digits, or an invalid entry) is left alone for the validation below to flag.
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
    // parseMarcFieldName fills endPosition with position itself when the saved name had no range (a single
    // position) — leave the "End" box blank in that case rather than echoing the start back into it.
    positionTo: isPositionTarget && parsed.endPosition !== parsed.position ? toPositionDisplay(parsed.endPosition) : '',
  };
};

// Field-cell control for a MARC condition (simplified model): a flat set of boxes — tag plus, for data fields, an
// optional subfield and optional indicator constraints. The subfield is always the query target (its value goes in
// the row's value box); with no subfield, the whole tag is the target (covers control fields and tag-level queries).
// The Tag box itself drives byte-position mode: typing a position-eligible tag (006, 007, 008, or ldr/LDR for the
// Leader) automatically reveals Start/End position boxes alongside it — there's no separate toggle. Typing "ldr"
// is normalized to "LDR" on blur, and the Leader has no whole-field form (no subfield/indicators and no bare-tag
// value), so it's only ever queried by byte position.
export const MarcFieldControl = ({ sourcePrefix, value, onFieldChange, index }) => {
  const [draft, setDraft] = useState(() => toDraft(value));
  // Whether the user has left the tag box since they last started editing it. A wrong-length tag is flagged
  // only once they leave (blur); focusing back in clears this, so re-editing a tag never nags mid-change.
  const [tagTouched, setTagTouched] = useState(false);
  // Whether the user has actually typed into the tag box at all (as opposed to merely focusing and leaving it
  // alone). Used to gate the stale-position-clearing blur logic below -- see its comment.
  const [tagEdited, setTagEdited] = useState(false);

  const buildFieldName = (state) => {
    if (isPositionEligibleTag(state.tag)) {
      if (state.positionFrom !== '') {
        // An empty/invalid "from" can't become a position at all. This can't be left for assembleMarcFieldName to
        // reject: Number('') is 0, a perfectly valid position, so an empty box would otherwise build marc_ldr_p00.
        if (!/^\d{1,2}$/.test(state.positionFrom)) return '';

        return assembleMarcFieldName({
          sourcePrefix,
          tag: isLeaderTag(state.tag) ? MARC_LEADER_TAG : state.tag,
          target: MARC_TARGETS.POSITION,
          position: Number(state.positionFrom),
          // assembleMarcFieldName is the authoritative reject-vs-collapse call: an equal-width or reversed range
          // (endPosition <= position) comes back null here, same as any other invalid state below.
          endPosition: state.positionTo === '' ? undefined : Number(state.positionTo),
        }) ?? '';
      }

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
  // Start/End position boxes auto-reveal for any position-eligible tag (006, 007, 008, or the Leader) — driven
  // entirely by what's typed into the Tag box, with no separate toggle.
  const showPositionBoxes = isPositionEligibleTag(draft.tag);

  // Flag the tag once it's full-length-but-wrong (e.g. "24a"), or once the user leaves the box holding the
  // wrong length (e.g. "24") — but never mid-entry while they're still typing toward a valid 3-digit tag. "LDR"
  // (the Leader) is a valid tag value in its own right, exempted from the 3-digit check.
  // A subfield/indicator is a single character, so any entry is already complete: flag an invalid one immediately.
  // A valid indicator is a-z, 0-9, or the backslash that stands in for a blank; empty means no constraint.
  const tagInvalid = draft.tag !== '' && !/^\d{3}$/.test(draft.tag) && !isLeaderTag(draft.tag)
    && (draft.tag.length === TAG_LENGTH || tagTouched);
  const subfieldInvalid = draft.subfield.length === SUBFIELD_LENGTH && !/^[a-z0-9]$/i.test(draft.subfield);
  const indicatorInvalid = (indicator) => indicator.length === INDICATOR_LENGTH && !/^[\\a-z0-9]$/i.test(indicator);
  // A position is a complete value the instant it's 1-2 digits — unlike the tag box there's no "still typing
  // toward a longer value" ambiguity, so (like a subfield/indicator) a bad entry is flagged immediately.
  const positionInvalid = (position) => position !== '' && !/^\d{1,2}$/.test(position);
  // A "To" that isn't strictly greater than "From" is invalid — an equal-width "range" collapses to nothing, and
  // a reversed one is nonsensical; both are flagged on the "To" box (rather than silently treated as a single
  // position), and buildFieldName above independently gets '' for both via assembleMarcFieldName's own check.
  // Also require "From" to be non-empty: Number('') is 0, so with "From" still blank and "To" set to e.g. '00',
  // 0 <= 0 would otherwise read as an (already) invalid range before the user has even typed a "From" value.
  const positionRangeInvalid = draft.positionTo !== '' && draft.positionFrom !== '' && Number(draft.positionTo) <= Number(draft.positionFrom);
  const positionFromInvalid = positionInvalid(draft.positionFrom);
  const positionToError = positionInvalid(draft.positionTo)
    ? <FormattedMessage id="ui-plugin-query-builder.marc.validation.position" />
    : (positionRangeInvalid && <FormattedMessage id="ui-plugin-query-builder.marc.validation.positionRange" />);
  // "To" filled with "From" still empty can't become a position at all (see buildFieldName) — flagged on the
  // "From" box itself, distinct from positionFromInvalid (a bad value) since here "From" is simply missing.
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

            if (isLeaderTag(draft.tag) && draft.tag !== 'LDR') {
              update({ tag: 'LDR', positionFrom: '', positionTo: '' });
            } else if (tagEdited && (draft.positionFrom !== '' || draft.positionTo !== '')) {
              // A Start/End position is specific to the tag it was entered against (byte offsets mean
              // different things on different tags), so any edit to the Tag box clears them on blur —
              // including a switch between two position-eligible tags (e.g. 006 -> 008), not just a switch
              // away from one. Scoped to blur (rather than every keystroke) so retyping a tag doesn't wipe
              // the boxes before the new tag lands. Gated on tagEdited so a saved field whose tag is outside
              // the UI's position-eligible allow-list (e.g. a round-tripped marc_001_p06) isn't destroyed by
              // a plain focus-and-blur that never actually changed the tag.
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
