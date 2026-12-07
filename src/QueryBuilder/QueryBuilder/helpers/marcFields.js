import { DATA_TYPES } from '../../../constants/dataTypes';

// A MARC field is referenced by name (e.g. marc_245_a), not enumerated as a column. These helpers assemble a
// canonical field name from the picker's state and parse one back (for editing a saved query). The grammar
// mirrors the backend (lib-fqm-query-processor MarcFieldFactory); ind1 always precedes ind2 in the canonical
// form when both are constraints.

export const MARC_DATA_TYPE = DATA_TYPES.MarcType;
// The grammar token for a blank indicator (backend stores it as '#'). The picker shows it as a backslash.
export const MARC_BLANK_INDICATOR = 'blank';

// Sentinel used as the field-dropdown option value for "MARC field". Selecting it puts the row into MARC mode,
// where MarcFieldControl builds the real field name. It's never sent to the backend.
export const MARC_FIELD_SENTINEL = '__marcField__';

export const MARC_VALUE_DATA_TYPE = DATA_TYPES.StringType;

// The generic MARC placeholder column ('marc', or '<source>.marc' on a composite). Its presence is what marks
// an entity type as MARC-capable.
export const findMarcPlaceholder = (columns = []) => {
  return columns.find((column) => column?.dataType?.dataType === MARC_DATA_TYPE) ?? null;
};

// The source-alias prefix a synthesized MARC field must carry, derived from the placeholder name:
// 'marc' -> '' (simple ET); 'marc_bib.marc' -> 'marc_bib.' (composite).
export const getMarcSourcePrefix = (placeholderName = '') => (placeholderName.endsWith('marc') ? placeholderName.slice(0, -'marc'.length) : '');

// MARC control fields (tags 00X) have no indicators or subfields — only the whole-tag form is valid. Mirrors the
// backend rule (tag starts with "00").
export const isControlFieldTag = (tag) => typeof tag === 'string' && tag.startsWith('00');

// Which part of the field the query condition applies to — the part the operator and value cell act on. The
// other parts act as fixed constraints that narrow which field occurrences match.
export const MARC_TARGETS = {
  TAG: 'tag',
  SUBFIELD: 'subfield',
  IND1: 'ind1',
  IND2: 'ind2',
  POSITION: 'position',
};

// The special tag for the MARC Leader (instead of a 3-digit numeric tag).
export const MARC_LEADER_TAG = 'ldr';

// Position-eligible tags are narrower than isControlFieldTag — only 006/007/008/Leader are exercised
// by the TestRail acceptance cases; isControlFieldTag remains the broader check for subfield/indicator suppression.
export const MARC_POSITION_CONTROL_TAGS = ['006', '007', '008'];

export const isLeaderTag = (tag) => typeof tag === 'string' && tag.trim().toLowerCase() === MARC_LEADER_TAG;

export const isPositionEligibleTag = (tag) => isLeaderTag(tag) || MARC_POSITION_CONTROL_TAGS.includes(tag);

const TAG = String.raw`\d{3}`;
const SUBFIELD = '[a-z0-9]';
const IND_VALUE = `${MARC_BLANK_INDICATOR}|[a-z0-9]`;

// Indicator-target form (one indicator constrained, the other targeted). The two indicators must differ.
const buildIndicatorTarget = (groups, base) => {
  if (groups.constraintInd === groups.targetInd) return null;

  const targetKey = groups.targetInd === '1' ? MARC_TARGETS.IND1 : MARC_TARGETS.IND2;
  const constraintKey = groups.constraintInd === '1' ? 'ind1' : 'ind2';

  return { ...base, target: targetKey, [constraintKey]: groups.val.toLowerCase() };
};

// Position-target form (marc_008_p06 or marc_ldr_p00_04): control field or leader at specific byte positions.
const buildPosition = (groups, base) => {
  const tag = groups.tag.toLowerCase();

  // Only valid for control fields (00X) or leader (ldr)
  if (tag !== MARC_LEADER_TAG && !isControlFieldTag(tag)) {
    return null;
  }

  const start = parseInt(groups.start, 10);
  const end = groups.end ? parseInt(groups.end, 10) : start;

  // If end is specified, it must be strictly greater than start (rejects equal or reversed)
  if (groups.end && end <= start) {
    return null;
  }

  return { ...base, tag, target: MARC_TARGETS.POSITION, position: start, endPosition: end };
};

const PATTERNS = [
  {
    re: new RegExp(`^marc_(?<tag>${TAG}|${MARC_LEADER_TAG})_p(?<start>\\d{2})(?:_(?<end>\\d{2}))?$`, 'i'),
    build: buildPosition,
  },
  {
    re: new RegExp(`^marc_(?<tag>${TAG})$`, 'i'),
    build: (groups, base) => ({ ...base, target: MARC_TARGETS.TAG }),
  },
  {
    re: new RegExp(`^marc_(?<tag>${TAG})_(?<subfield>${SUBFIELD})$`, 'i'),
    build: (groups, base) => ({ ...base, target: MARC_TARGETS.SUBFIELD, subfield: groups.subfield.toLowerCase() }),
  },
  {
    re: new RegExp(`^marc_(?<tag>${TAG})_ind(?<ind>[12])$`, 'i'),
    build: (groups, base) => ({ ...base, target: groups.ind === '1' ? MARC_TARGETS.IND1 : MARC_TARGETS.IND2 }),
  },
  {
    re: new RegExp(`^marc_(?<tag>${TAG})_ind(?<ind>[12])_(?<val>${IND_VALUE})_(?<subfield>${SUBFIELD})$`, 'i'),
    build: (groups, base) => ({
      ...base,
      target: MARC_TARGETS.SUBFIELD,
      subfield: groups.subfield.toLowerCase(),
      [groups.ind === '1' ? 'ind1' : 'ind2']: groups.val.toLowerCase(),
    }),
  },
  {
    re: new RegExp(
      `^marc_(?<tag>${TAG})_ind1_(?<ind1>${IND_VALUE})_ind2_(?<ind2>${IND_VALUE})_(?<subfield>${SUBFIELD})$`,
      'i',
    ),
    build: (groups, base) => ({
      ...base,
      target: MARC_TARGETS.SUBFIELD,
      subfield: groups.subfield.toLowerCase(),
      ind1: groups.ind1.toLowerCase(),
      ind2: groups.ind2.toLowerCase(),
    }),
  },
  {
    // Constrained field, no subfield (marc_245_ind1_0): the whole field narrowed to occurrences whose indicator
    // is fixed. The tag value is the target (not the indicator), so it behaves like a value field.
    re: new RegExp(`^marc_(?<tag>${TAG})_ind(?<ind>[12])_(?<val>${IND_VALUE})$`, 'i'),
    build: (groups, base) => ({
      ...base,
      target: MARC_TARGETS.TAG,
      [groups.ind === '1' ? 'ind1' : 'ind2']: groups.val.toLowerCase(),
    }),
  },
  {
    // Two indicators constrained, no subfield (marc_245_ind1_1_ind2_2): whole field with both indicators fixed.
    re: new RegExp(`^marc_(?<tag>${TAG})_ind1_(?<ind1>${IND_VALUE})_ind2_(?<ind2>${IND_VALUE})$`, 'i'),
    build: (groups, base) => ({
      ...base,
      target: MARC_TARGETS.TAG,
      ind1: groups.ind1.toLowerCase(),
      ind2: groups.ind2.toLowerCase(),
    }),
  },
  {
    re: new RegExp(`^marc_(?<tag>${TAG})_ind(?<constraintInd>[12])_(?<val>${IND_VALUE})_ind(?<targetInd>[12])$`, 'i'),
    build: buildIndicatorTarget,
  },
];

// A control field (00X) is only valid as the bare tag: the tag itself is the target, with no subfield and no
// indicator constraints. Note the new constrained-field forms are also target=TAG, so the guard can't key off
// target alone — it must check that no subfield/indicator is present.
const isPlainTag = (parsed) => (
  parsed.target === MARC_TARGETS.TAG && parsed.subfield === null && parsed.ind1 === null && parsed.ind2 === null
);

/**
 * Parse a MARC field name into picker state, or null if it isn't a MARC field name.
 * Shape: { sourcePrefix, tag, target, subfield, ind1, ind2, position, endPosition } where ind1/ind2 are constraint values (or null),
 * and for an indicator target the targeted indicator carries no value. position/endPosition are only set for POSITION targets.
 */
export function parseMarcFieldName(name) {
  if (typeof name !== 'string') return null;

  const lastDot = name.lastIndexOf('.');
  const sourcePrefix = lastDot >= 0 ? name.slice(0, lastDot + 1) : '';
  const core = lastDot >= 0 ? name.slice(lastDot + 1) : name;

  const hit = PATTERNS
    .map(({ build, re }) => ({ build, match: re.exec(core) }))
    .find(({ match }) => Boolean(match));

  if (!hit) return null;

  const groups = hit.match.groups;
  const result = hit.build(groups, {
    sourcePrefix, tag: groups.tag, subfield: null, ind1: null, ind2: null, position: null, endPosition: null,
  });

  // Control fields (00X) have no subfields or indicators — only the bare tag is valid, so reject any subfield or
  // indicator form on a control tag (marc_008_a, marc_008_ind1, marc_008_ind1_0). Keeps the grammar authoritative.
  // Exception: position targets are allowed on control fields.
  if (result && isControlFieldTag(result.tag) && result.target !== MARC_TARGETS.POSITION && !isPlainTag(result)) {
    return null;
  }

  return result;
}

export const isMarcFieldName = (name) => parseMarcFieldName(name) !== null;

// True when the field name targets an indicator, as opposed to a subfield or the whole tag. Used to decide
// when the value input should offer the enumerated indicator list.
export const isMarcIndicatorTarget = (name) => {
  const target = parseMarcFieldName(name)?.target;

  return target === MARC_TARGETS.IND1 || target === MARC_TARGETS.IND2;
};

// Format a position/endPosition pair as "06" or "35-37" (for labels/display). Defined ahead of
// getMarcColumnLabel, which is the first caller below.
const formatPositionRange = (position, endPosition) => {
  const start = String(position).padStart(2, '0');

  if (endPosition === position) {
    return start;
  }
  const end = String(endPosition).padStart(2, '0');

  return `${start}-${end}`;
};

// Human-readable column/header label for a MARC field name, e.g. "MARC 245 ind1=0", "MARC 245$a",
// "MARC 245 ind1=1 $a", "MARC 245 ind1", "MARC 008/06", "MARC ldr/00-04" — mirrors the backend's MarcFieldName label. Returns the raw name if it
// isn't a MARC field.
export const getMarcColumnLabel = (name) => {
  const parsed = parseMarcFieldName(name);

  if (!parsed) return name;

  const { tag, target, subfield, ind1, ind2, position, endPosition } = parsed;

  // Position target: "MARC 008/06" or "MARC ldr/00-04"
  if (target === MARC_TARGETS.POSITION) {
    const rangeStr = formatPositionRange(position, endPosition);

    return `MARC ${tag}/${rangeStr}`;
  }

  const hasConstraint = ind1 !== null || ind2 !== null;
  let label = `MARC ${tag}`;

  if (ind1 !== null) label += ` ind1=${ind1}`;
  if (ind2 !== null) label += ` ind2=${ind2}`;

  if (target === MARC_TARGETS.IND1 || target === MARC_TARGETS.IND2) {
    label += ` ind${target === MARC_TARGETS.IND1 ? '1' : '2'}`;
  } else if (subfield !== null) {
    // Attached ("MARC 245$a") when unconstrained; spaced ("... $a") when following an indicator constraint.
    label += hasConstraint ? ` $${subfield}` : `$${subfield}`;
  }

  return label;
};

// Normalize an indicator input to its stored value: null when nothing was entered (no constraint on that
// indicator), otherwise the lowercased value. Note a literal 'blank' is a real value here, not an empty input.
const normalizeIndicatorValue = (value) => (
  value === '' || value === null || value === undefined ? null : String(value).toLowerCase()
);

// A normalized indicator value is valid when it's absent (null, i.e. no constraint), the blank token, or a single
// alphanumeric character.
const isValidIndicatorValue = (value) => (
  value === null || value === MARC_BLANK_INDICATOR || /^[a-z0-9]$/.test(value)
);

const indicatorConstraint = (position, value) => (value === null ? '' : `_ind${position}_${value}`);

// Format a position/endPosition pair as "06" or "35_37" (for field names/assembly).
const formatPositionRangeForName = (position, endPosition) => {
  const start = String(position).padStart(2, '0');

  if (endPosition === position) {
    return start;
  }
  const end = String(endPosition).padStart(2, '0');

  return `${start}_${end}`;
};

// Build a position field name, or null if invalid.
//
// Note on the parse/assemble asymmetry for a single position: parseMarcFieldName fills endPosition with
// position itself when the saved name had no range (e.g. marc_008_p06 parses to position: 6, endPosition: 6).
// This function does NOT accept that round-tripped shape back — an explicit endPosition === position is
// rejected below (endPosition <= position), not collapsed into a single-position name. That's intentional: it
// keeps exactly one spelling for "single position" (no range suffix) and forces callers to omit endPosition
// entirely to get it, rather than passing it equal to position. So
// assembleMarcFieldName(parseMarcFieldName('marc_008_p06')) returns null, by design — a future reader
// shouldn't mistake that for a bug.
const buildPositionFieldName = ({ sourcePrefix = '', tag, position, endPosition }) => {
  // Only valid for control fields (00X) or leader. isControlFieldTag alone only checks a '00' prefix, which
  // would also accept a malformed tag like '00' (2 chars) or '00a' — require the full 3-digit tag too, so a
  // field name is only ever built from a tag parseMarcFieldName can read back.
  if (tag !== MARC_LEADER_TAG && !(/^\d{3}$/.test(tag ?? '') && isControlFieldTag(tag))) {
    return null;
  }

  // Position must be an integer 0–99
  if (!Number.isInteger(position) || position < 0 || position > 99) {
    return null;
  }

  // If endPosition is given, it must be an integer 0–99 strictly greater than position
  if (endPosition !== null && endPosition !== undefined) {
    if (!Number.isInteger(endPosition) || endPosition < 0 || endPosition > 99 || endPosition <= position) {
      return null;
    }
    const rangeStr = formatPositionRangeForName(position, endPosition);

    return `${sourcePrefix}marc_${tag}_p${rangeStr}`;
  }

  // Single position
  const posStr = String(position).padStart(2, '0');

  return `${sourcePrefix}marc_${tag}_p${posStr}`;
};

// Builds the part of the field name after `marc_<tag>` for each target, or null if the state is invalid for that
// target. Kept as a lookup so assembleMarcFieldName stays flat.
const SUFFIX_BUILDERS = {
  // Whole tag (marc_245), optionally narrowed by indicator constraint(s) (marc_245_ind1_0), no subfield.
  [MARC_TARGETS.TAG]: ({ c1, c2 }) => `${indicatorConstraint(1, c1)}${indicatorConstraint(2, c2)}`,
  [MARC_TARGETS.SUBFIELD]: ({ subfield, c1, c2 }) => {
    if (!/^[a-z0-9]$/i.test(subfield ?? '')) return null;

    return `${indicatorConstraint(1, c1)}${indicatorConstraint(2, c2)}_${String(subfield).toLowerCase()}`;
  },
  [MARC_TARGETS.IND1]: ({ c2 }) => (c2 === null ? '_ind1' : `_ind2_${c2}_ind1`),
  [MARC_TARGETS.IND2]: ({ c1 }) => (c1 === null ? '_ind2' : `_ind1_${c1}_ind2`),
};

/**
 * Assemble a canonical MARC field name from picker state, or null if the state isn't complete enough to be valid.
 */
export function assembleMarcFieldName({ sourcePrefix = '', tag, target, subfield, ind1, ind2, position, endPosition } = {}) {
  // Position target is handled separately and can have 'ldr' as tag, so check it first.
  if (target === MARC_TARGETS.POSITION) {
    return buildPositionFieldName({ sourcePrefix, tag, position, endPosition });
  }

  if (!/^\d{3}$/.test(tag ?? '')) return null;

  // Control fields (00X) are only valid as the bare tag. Ignore any (possibly stale) subfield/indicator state —
  // mirrors the parser's control-field rule so we never emit an invalid name like marc_008_ind1_0.
  if (isControlFieldTag(tag)) {
    return `${sourcePrefix}marc_${tag}`;
  }

  const builder = SUFFIX_BUILDERS[target];

  if (!builder) return null;

  const c1 = normalizeIndicatorValue(ind1);
  const c2 = normalizeIndicatorValue(ind2);

  if (!isValidIndicatorValue(c1) || !isValidIndicatorValue(c2)) return null;

  const suffix = builder({ subfield, c1, c2 });

  return suffix === null ? null : `${sourcePrefix}marc_${tag}${suffix}`;
}

// True when the field name targets a byte position (as opposed to a subfield, indicator, or the whole tag).
export const isMarcPositionTarget = (name) => {
  const target = parseMarcFieldName(name)?.target;

  return target === MARC_TARGETS.POSITION;
};

// The width of a position target (endPosition - position + 1), or null for non-position fields.
export const getMarcPositionWidth = (name) => {
  const parsed = parseMarcFieldName(name);

  if (!parsed || parsed.target !== MARC_TARGETS.POSITION) {
    return null;
  }

  return parsed.endPosition - parsed.position + 1;
};

// The range label (bare "06" or "35-37") for a position target, or null for non-position fields.
export const getMarcPositionRangeLabel = (name) => {
  const parsed = parseMarcFieldName(name);

  if (!parsed || parsed.target !== MARC_TARGETS.POSITION) {
    return null;
  }

  return formatPositionRange(parsed.position, parsed.endPosition);
};

// True when both field names are position targets on the same tag, allowing a width change (narrowing/
// widening a range, or toggling single <-> range) to be recognized as distinct from a genuine field switch.
// No restriction on which tags are involved — it works for any tag the grammar accepts as a position target,
// not just the UI's position-eligible allow-list ({006,007,008,ldr}; see isPositionEligibleTag).
export const isSamePositionField = (name, previousName) => {
  const parsed = parseMarcFieldName(name);
  const previousParsed = parseMarcFieldName(previousName);

  return Boolean(
    parsed?.target === MARC_TARGETS.POSITION
      && previousParsed?.target === MARC_TARGETS.POSITION
      && parsed.tag === previousParsed.tag,
  );
};
