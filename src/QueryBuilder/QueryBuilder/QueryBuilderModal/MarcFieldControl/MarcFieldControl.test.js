import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormattedMessage } from 'react-intl';
import Intl from '../../../../../test/jest/__mock__/intlProvider.mock';
import { MarcFieldControl } from './MarcFieldControl';

const setup = (props = {}) => {
  const onFieldChange = jest.fn();
  const utils = render(
    <Intl>
      <MarcFieldControl index={0} onFieldChange={onFieldChange} {...props} />
    </Intl>,
  );

  return { onFieldChange, ...utils };
};

const change = (el, value) => fireEvent.change(el, { target: { value } });

// user-event and Testing Library can resolve different copies of @testing-library/dom, and then user-event's
// events aren't wrapped in act. Without this the re-render after the blur lands after the assertions.
const leaveBox = () => act(() => { userEvent.tab(); });

const defaultProps = {
  index: 0,
  onFieldChange: jest.fn(),
};

afterEach(cleanup);

describe('MarcFieldControl (subfield-target model)', () => {
  it('shows the tag, subfield, and both indicator constraints', () => {
    const { getByTestId, queryByTestId } = setup();

    change(getByTestId('marc-tag-0'), '245');

    expect(getByTestId('marc-tag-0')).toBeInTheDocument();
    expect(getByTestId('marc-subfield-0')).toBeInTheDocument();
    expect(getByTestId('marc-ind1-0')).toBeInTheDocument();
    expect(getByTestId('marc-ind2-0')).toBeInTheDocument();
    expect(queryByTestId('marc-target-0')).not.toBeInTheDocument();
  });

  it('assembles a subfield field name with indicator constraints', () => {
    const { getByTestId, onFieldChange } = setup();

    change(getByTestId('marc-tag-0'), '245');
    change(getByTestId('marc-subfield-0'), 'a');
    expect(onFieldChange).toHaveBeenLastCalledWith('marc_245_a');

    change(getByTestId('marc-ind1-0'), '1');
    change(getByTestId('marc-ind2-0'), '2');
    expect(onFieldChange).toHaveBeenLastCalledWith('marc_245_ind1_1_ind2_2_a');
  });

  it('targets the whole tag when no subfield is entered', () => {
    const { getByTestId, onFieldChange } = setup();

    change(getByTestId('marc-tag-0'), '245');

    expect(onFieldChange).toHaveBeenLastCalledWith('marc_245');
  });

  it('builds a whole-field indicator constraint when an indicator is set without a subfield', () => {
    const { getByTestId, onFieldChange } = setup();

    change(getByTestId('marc-tag-0'), '245');
    change(getByTestId('marc-ind1-0'), '0');

    expect(onFieldChange).toHaveBeenLastCalledWith('marc_245_ind1_0');
  });

  it('pins an indicator constraint typed as text, treating a backslash as blank', () => {
    const { getByTestId, onFieldChange } = setup();

    change(getByTestId('marc-tag-0'), '245');
    change(getByTestId('marc-subfield-0'), 'a');
    change(getByTestId('marc-ind1-0'), '\\');

    expect(onFieldChange).toHaveBeenLastCalledWith('marc_245_ind1_blank_a');
  });

  it('treats an empty indicator box as no constraint', () => {
    const { getByTestId, onFieldChange } = setup({ value: 'marc_245_ind1_1_a' });

    expect(getByTestId('marc-ind1-0').value).toBe('1');
    change(getByTestId('marc-ind1-0'), '');

    expect(onFieldChange).toHaveBeenLastCalledWith('marc_245_a');
  });

  it('prepends the composite source prefix', () => {
    const { getByTestId, onFieldChange } = setup({ sourcePrefix: 'marc_bib.' });

    change(getByTestId('marc-tag-0'), '245');
    change(getByTestId('marc-subfield-0'), 'a');

    expect(onFieldChange).toHaveBeenLastCalledWith('marc_bib.marc_245_a');
  });

  it('restricts control-field tags (00X) to the whole tag (no subfield/indicators)', () => {
    const { getByTestId, queryByTestId, onFieldChange } = setup();

    change(getByTestId('marc-tag-0'), '008');

    expect(queryByTestId('marc-subfield-0')).not.toBeInTheDocument();
    expect(queryByTestId('marc-ind1-0')).not.toBeInTheDocument();
    expect(queryByTestId('marc-ind2-0')).not.toBeInTheDocument();
    expect(onFieldChange).toHaveBeenLastCalledWith('marc_008');
  });

  it('round-trips a saved subfield field name into its inputs', () => {
    const { getByTestId } = setup({ value: 'marc_245_ind1_1_ind2_2_a' });

    expect(getByTestId('marc-tag-0').value).toBe('245');
    expect(getByTestId('marc-subfield-0').value).toBe('a');
    expect(getByTestId('marc-ind1-0').value).toBe('1');
    expect(getByTestId('marc-ind2-0').value).toBe('2');
  });

  it('round-trips a saved blank-indicator constraint back to a backslash', () => {
    const { getByTestId } = setup({ value: 'marc_245_ind1_blank_a' });

    expect(getByTestId('marc-ind1-0').value).toBe('\\');
    expect(getByTestId('marc-ind2-0').value).toBe('');
  });

  it('does not flag a partially-typed tag while still in the box', () => {
    const { getByTestId } = setup();

    change(getByTestId('marc-tag-0'), '24'); // still mid-entry, hasn't left the box

    expect(getByTestId('marc-tag-0')).toHaveAttribute('aria-invalid', 'false');
  });

  it('flags a wrong-length tag once the user clicks out of the box', () => {
    const { getByTestId } = setup();
    const tag = getByTestId('marc-tag-0');

    change(tag, '24');
    expect(tag).toHaveAttribute('aria-invalid', 'false'); // not yet — still focused

    fireEvent.blur(tag);
    expect(tag).toHaveAttribute('aria-invalid', 'true'); // left it at 2 digits
  });

  it('does not re-flag mid-edit when a previously-valid tag is shortened (only on the next blur)', () => {
    const { getByTestId } = setup();
    const tag = getByTestId('marc-tag-0');

    // Enter a valid tag and leave the box.
    change(tag, '245');
    fireEvent.blur(tag);
    expect(tag).toHaveAttribute('aria-invalid', 'false');

    // Focus back in and shorten it — must NOT flag while still editing.
    fireEvent.focus(tag);
    change(tag, '24');
    expect(tag).toHaveAttribute('aria-invalid', 'false');

    // Only flags again once the user leaves the box.
    fireEvent.blur(tag);
    expect(tag).toHaveAttribute('aria-invalid', 'true');
  });

  it('flags a full-length invalid tag, and clears it once valid', () => {
    const { getByTestId } = setup();
    const tag = getByTestId('marc-tag-0');

    change(tag, '24a'); // 3 chars but not all digits
    expect(tag).toHaveAttribute('aria-invalid', 'true');

    change(tag, '245'); // corrected — error clears live
    expect(tag).toHaveAttribute('aria-invalid', 'false');
  });

  it('does not flag an empty tag', () => {
    const { getByTestId } = setup();
    const tag = getByTestId('marc-tag-0');

    change(tag, '2');
    change(tag, ''); // cleared back to empty

    expect(tag).toHaveAttribute('aria-invalid', 'false');
  });

  it('flags an invalid subfield, and clears it once valid', () => {
    const { getByTestId } = setup();

    change(getByTestId('marc-tag-0'), '245');
    const subfield = getByTestId('marc-subfield-0');

    change(subfield, '!');
    expect(subfield).toHaveAttribute('aria-invalid', 'true');

    change(subfield, 'a');
    expect(subfield).toHaveAttribute('aria-invalid', 'false');
  });

  it('flags an invalid indicator in either box, and clears it once valid', () => {
    const { getByTestId } = setup();

    change(getByTestId('marc-tag-0'), '245');
    const ind1 = getByTestId('marc-ind1-0');
    const ind2 = getByTestId('marc-ind2-0');

    change(ind1, '!');
    expect(ind1).toHaveAttribute('aria-invalid', 'true');

    change(ind1, '0');
    expect(ind1).toHaveAttribute('aria-invalid', 'false');

    // Second indicator is validated independently.
    change(ind2, '#');
    expect(ind2).toHaveAttribute('aria-invalid', 'true');
  });

  it('accepts a backslash (blank) as a valid indicator', () => {
    const { getByTestId } = setup();

    change(getByTestId('marc-tag-0'), '245');
    const ind1 = getByTestId('marc-ind1-0');

    change(ind1, '\\');
    expect(ind1).toHaveAttribute('aria-invalid', 'false');
  });

  it('clears the field name while an indicator is invalid, so the operator stays hidden', () => {
    const { getByTestId, onFieldChange } = setup();

    change(getByTestId('marc-tag-0'), '245');
    change(getByTestId('marc-subfield-0'), 'a');
    expect(onFieldChange).toHaveBeenLastCalledWith('marc_245_a');

    // Invalid indicator → no valid field name (empty), exactly as an invalid tag/subfield behaves.
    change(getByTestId('marc-ind1-0'), '#');
    expect(onFieldChange).toHaveBeenLastCalledWith('');

    // Correcting it restores the field name.
    change(getByTestId('marc-ind1-0'), '0');
    expect(onFieldChange).toHaveBeenLastCalledWith('marc_245_ind1_0_a');
  });

  it('selects the box contents on focus so typing overwrites the single character', () => {
    const { getByTestId } = setup({ value: 'marc_245_ind1_1_ind2_2_a' });

    ['marc-ind1-0', 'marc-ind2-0'].forEach((testId) => {
      const indicator = getByTestId(testId);

      fireEvent.focus(indicator);

      expect(indicator.selectionStart).toBe(0);
      expect(indicator.selectionEnd).toBe(indicator.value.length);
    });
  });
});

describe('MarcFieldControl (Tag-box-driven position model)', () => {
  it('shows Start/End position boxes automatically for 006, 007, and 008, with no checkbox', () => {
    ['006', '007', '008'].forEach((tag) => {
      const { unmount } = render(<MarcFieldControl {...defaultProps} />);

      userEvent.type(screen.getByTestId('marc-tag-0'), tag);

      expect(screen.getByTestId('marc-position-from-0')).toBeInTheDocument();
      expect(screen.getByTestId('marc-position-to-0')).toBeInTheDocument();
      expect(screen.queryByTestId('marc-leader-0')).not.toBeInTheDocument();
      expect(screen.queryByTestId('marc-position-toggle-0')).not.toBeInTheDocument();
      unmount();
    });
  });

  it.each(['000', '001', '002', '003', '004', '005', '009'])(
    'does not offer position boxes for control field %s, only the 006/007/008 and the Leader',
    (tag) => {
      const { onFieldChange } = setup();

      userEvent.type(screen.getByTestId('marc-tag-0'), tag);

      expect(screen.queryByTestId('marc-position-from-0')).not.toBeInTheDocument();
      expect(screen.queryByTestId('marc-position-to-0')).not.toBeInTheDocument();
      expect(onFieldChange).toHaveBeenLastCalledWith(`marc_${tag}`);
    },
  );

  it('does not show position boxes, or subfield/indicator boxes, for tag 000', () => {
    render(<MarcFieldControl {...defaultProps} />);

    userEvent.type(screen.getByTestId('marc-tag-0'), '000');

    expect(screen.queryByTestId('marc-position-from-0')).not.toBeInTheDocument();
    expect(screen.queryByTestId('marc-subfield-0')).not.toBeInTheDocument();
    expect(screen.queryByTestId('marc-ind1-0')).not.toBeInTheDocument();
  });

  it('treats a Tag value of ldr as the Leader: hides subfield/indicator, shows position boxes, normalizes case on blur', () => {
    render(<MarcFieldControl {...defaultProps} />);
    const tagInput = screen.getByTestId('marc-tag-0');

    userEvent.type(tagInput, 'ldr');
    expect(screen.getByTestId('marc-position-from-0')).toBeInTheDocument();
    expect(screen.queryByTestId('marc-subfield-0')).not.toBeInTheDocument();

    fireEvent.blur(tagInput);
    expect(tagInput).toHaveValue('LDR');
  });

  it('pads a single-digit position to 2 digits on blur', () => {
    render(<MarcFieldControl {...defaultProps} />);

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    const fromInput = screen.getByTestId('marc-position-from-0');

    userEvent.type(fromInput, '6');
    fireEvent.blur(fromInput);
    expect(fromInput).toHaveValue('06');
  });

  it('shows "Enter a start position" when End is filled but Start is empty, and does not silently build a whole-tag query', () => {
    const { onFieldChange } = setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '08');

    expect(screen.getByText('ui-plugin-query-builder.marc.validation.positionStart')).toBeInTheDocument();
    // Start empty + End filled is an incomplete range, not a whole-tag query -- must not become marc_008.
    expect(onFieldChange).toHaveBeenLastCalledWith('');
  });

  it('rejects a reversed range, naming the start the end has to come after', () => {
    const { onFieldChange } = setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    userEvent.type(screen.getByTestId('marc-position-from-0'), '10');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '05');

    expect(screen.getByText('ui-plugin-query-builder.marc.validation.positionRange')).toBeInTheDocument();
    expect(FormattedMessage.mock.calls.map(([props]) => props)).toContainEqual(
      expect.objectContaining({ id: 'ui-plugin-query-builder.marc.validation.positionRange', values: { start: '10' } }),
    );
    expect(onFieldChange).toHaveBeenLastCalledWith('');
  });

  it('names a single-digit start with its leading zero', () => {
    render(<MarcFieldControl {...defaultProps} />);

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    userEvent.type(screen.getByTestId('marc-position-from-0'), '8');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '05');

    expect(FormattedMessage.mock.calls.map(([props]) => props)).toContainEqual(
      expect.objectContaining({ id: 'ui-plugin-query-builder.marc.validation.positionRange', values: { start: '08' } }),
    );
  });

  it.each([
    ['008', '06', 'marc_008_p06'],
    ['ldr', '05', 'marc_ldr_p05'],
  ])('treats an end equal to the start as the single position (%s %s)', (tag, position, fieldName) => {
    const { onFieldChange } = setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), tag);
    userEvent.type(screen.getByTestId('marc-position-from-0'), position);
    userEvent.type(screen.getByTestId('marc-position-to-0'), position);

    expect(screen.queryByText('ui-plugin-query-builder.marc.validation.positionRange')).not.toBeInTheDocument();
    expect(screen.getByTestId('marc-position-to-0')).not.toHaveAttribute('aria-invalid', 'true');
    expect(onFieldChange).toHaveBeenLastCalledWith(fieldName);
  });

  it('still builds the range once the end moves past the start', () => {
    const { onFieldChange } = setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    userEvent.type(screen.getByTestId('marc-position-from-0'), '06');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '06');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '{backspace}8');

    expect(onFieldChange).toHaveBeenLastCalledWith('marc_008_p06_08');
  });

  it('flags a non-digit position value immediately, without waiting for blur', () => {
    render(<MarcFieldControl {...defaultProps} />);

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    const fromInput = screen.getByTestId('marc-position-from-0');

    userEvent.type(fromInput, '#');

    expect(fromInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('ui-plugin-query-builder.marc.validation.position')).toBeInTheDocument();
  });

  it('clears Start/End as soon as the Tag changes, without waiting for blur', () => {
    const { onFieldChange } = setup();
    const tagInput = screen.getByTestId('marc-tag-0');

    userEvent.type(tagInput, '008');
    userEvent.type(screen.getByTestId('marc-position-from-0'), '35');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '37');

    userEvent.clear(tagInput);
    userEvent.type(tagInput, '006');

    expect(tagInput).toHaveFocus();
    expect(screen.getByTestId('marc-position-from-0')).toHaveValue('');
    expect(screen.getByTestId('marc-position-to-0')).toHaveValue('');
    expect(onFieldChange).toHaveBeenLastCalledWith('marc_006');
  });

  it.each([
    ['23', '', 'marc-position-from-0'],
    ['45', '', 'marc-position-from-0'],
    ['20', '23', 'marc-position-to-0'],
  ])('flags a Leader search past position 22 (start "%s", end "%s") under that box', (from, to, testId) => {
    const { onFieldChange } = setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), 'ldr');
    userEvent.type(screen.getByTestId('marc-position-from-0'), from);
    userEvent.type(screen.getByTestId('marc-position-to-0'), to);

    expect(screen.getByTestId(testId)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('ui-plugin-query-builder.marc.validation.leaderPosition')).toBeInTheDocument();
    expect(onFieldChange).toHaveBeenLastCalledWith('');
  });

  it.each([
    ['ldr', '22', 'marc_ldr_p22'],
    ['008', '23', 'marc_008_p23'],
  ])('accepts %s position %s', (tag, from, fieldName) => {
    const { onFieldChange } = setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), tag);
    userEvent.type(screen.getByTestId('marc-position-from-0'), from);

    expect(screen.queryByText('ui-plugin-query-builder.marc.validation.leaderPosition')).not.toBeInTheDocument();
    expect(onFieldChange).toHaveBeenLastCalledWith(fieldName);
  });

  it.each([
    ['008', '35', '37', 'marc_008_p35_37'],
    ['ldr', '05', '07', 'marc_ldr_p05_07'],
  ])('keeps Start/End when the %s Tag box is visited again without editing', (tag, from, to, fieldName) => {
    const { onFieldChange } = setup();
    const tagInput = screen.getByTestId('marc-tag-0');

    userEvent.type(tagInput, tag);
    userEvent.type(screen.getByTestId('marc-position-from-0'), from);
    userEvent.type(screen.getByTestId('marc-position-to-0'), to);

    userEvent.click(tagInput);
    leaveBox();

    expect(screen.getByTestId('marc-position-from-0')).toHaveValue(from);
    expect(screen.getByTestId('marc-position-to-0')).toHaveValue(to);
    expect(onFieldChange).toHaveBeenLastCalledWith(fieldName);
  });

  it('round-trips a saved Leader position field name, redisplaying LDR in the Tag box', () => {
    render(<MarcFieldControl {...defaultProps} value="marc_ldr_p06" />);

    expect(screen.getByTestId('marc-tag-0')).toHaveValue('LDR');
    expect(screen.getByTestId('marc-position-from-0')).toHaveValue('06');
  });

  it('does not destroy a round-tripped position field outside the position-eligible allow-list on a plain focus+blur of the Tag box', () => {
    const { onFieldChange } = setup({ value: 'marc_001_p06' });
    const tagInput = screen.getByTestId('marc-tag-0');

    expect(tagInput).toHaveValue('001');
    expect(screen.queryByTestId('marc-position-from-0')).not.toBeInTheDocument();

    fireEvent.focus(tagInput);
    fireEvent.blur(tagInput);

    expect(onFieldChange).not.toHaveBeenCalled();
  });

  it('round-trips and re-emits a Leader position field name with a composite source prefix', () => {
    const onFieldChange = jest.fn();

    render(<MarcFieldControl index={0} onFieldChange={onFieldChange} sourcePrefix="marc_bib." value="marc_bib.marc_ldr_p06" />);

    expect(screen.getByTestId('marc-tag-0')).toHaveValue('LDR');
    expect(screen.getByTestId('marc-position-from-0')).toHaveValue('06');

    // Confirms buildFieldName (not just toDraft's initial parse) also carries the prefix through.
    userEvent.type(screen.getByTestId('marc-position-to-0'), '08');
    expect(onFieldChange).toHaveBeenLastCalledWith('marc_bib.marc_ldr_p06_08');
  });
});

describe('MarcFieldControl position errors wait for the entry to finish', () => {
  const RANGE_ERROR = 'ui-plugin-query-builder.marc.validation.positionRange';
  const START_ERROR = 'ui-plugin-query-builder.marc.validation.positionStart';

  it('stays quiet, and keeps the field, while the end is only half typed', () => {
    const { onFieldChange } = setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    userEvent.type(screen.getByTestId('marc-position-from-0'), '01');
    onFieldChange.mockClear();

    userEvent.type(screen.getByTestId('marc-position-to-0'), '0');

    expect(screen.queryByText(RANGE_ERROR)).not.toBeInTheDocument();
    expect(screen.getByTestId('marc-position-to-0')).not.toHaveAttribute('aria-invalid', 'true');
    // Reporting '' here would collapse the operator and value cells until the second digit arrives.
    expect(onFieldChange).not.toHaveBeenCalledWith('');

    userEvent.type(screen.getByTestId('marc-position-to-0'), '5');

    expect(onFieldChange).toHaveBeenLastCalledWith('marc_008_p01_05');
    expect(screen.queryByText(RANGE_ERROR)).not.toBeInTheDocument();
  });

  it('flags a single-digit reversed end once the user leaves the box', () => {
    const { onFieldChange } = setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    userEvent.type(screen.getByTestId('marc-position-from-0'), '10');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '5');

    expect(screen.queryByText(RANGE_ERROR)).not.toBeInTheDocument();

    leaveBox();

    expect(screen.getByText(RANGE_ERROR)).toBeInTheDocument();
    expect(onFieldChange).toHaveBeenLastCalledWith('');
  });

  it('asks for the missing start only once the end is finished', () => {
    setup();

    userEvent.type(screen.getByTestId('marc-tag-0'), '008');
    userEvent.type(screen.getByTestId('marc-position-to-0'), '0');

    expect(screen.queryByText(START_ERROR)).not.toBeInTheDocument();

    leaveBox();

    expect(screen.getByText(START_ERROR)).toBeInTheDocument();
  });
});

describe('MarcFieldControl indicator and subfield boxes', () => {
  const BOXES = ['marc-ind1-0', 'marc-ind2-0', 'marc-subfield-0'];
  const expectNoBoxes = () => BOXES.forEach((testId) => expect(screen.queryByTestId(testId)).not.toBeInTheDocument());

  // userEvent.type never leaves the box, so nothing here depends on a blur.
  it.each(['ldr', 'LdR', 'LDR'])('are gone from the first letter while %s is typed', (leader) => {
    setup();
    let typed = '';

    [...leader].forEach((letter) => {
      userEvent.type(screen.getByTestId('marc-tag-0'), letter);
      typed += letter;

      expect(screen.getByTestId('marc-tag-0')).toHaveValue(typed);
      expectNoBoxes();
    });

    expect(screen.getByTestId('marc-position-from-0')).toBeInTheDocument();
  });

  it('are hidden for a tag that can no longer be a data tag', () => {
    const { getByTestId } = setup();

    change(getByTestId('marc-tag-0'), '24a');

    expectNoBoxes();
  });

  it.each(['', '2', '24', '245'])('stay while the tag reads "%s" and can still be a data tag', (tag) => {
    const { getByTestId } = setup();

    change(getByTestId('marc-tag-0'), tag);

    BOXES.forEach((testId) => expect(getByTestId(testId)).toBeInTheDocument());
  });
});
