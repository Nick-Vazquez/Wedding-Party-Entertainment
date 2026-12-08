-- Split event_planning.planning.venueAndContacts (one free-text blob) into structured keys:
-- venueName, venueAddress, contactName, contactPhone, notes, notesOnPrintouts.
--
-- Free text can't be parsed into name/address/phone reliably, so the old blob moves to notes verbatim with
-- notesOnPrintouts = true: nothing is lost and printouts keep showing it, as before. The DJ re-files it by hand.
-- Rows that already have notes (written by the new app) only lose the legacy key.
-- Data-only change to a jsonb column: table, RLS policies and grants are untouched.
-- The updated_at trigger is paused so printouts' "Last updated" stamp doesn't jump for every event.
alter table event_planning disable trigger event_planning_set_updated_at;

update event_planning
set planning = case
    when planning ? 'notes' or btrim(coalesce(planning->>'venueAndContacts', '')) = ''
      then planning - 'venueAndContacts'
    else (planning - 'venueAndContacts')
      || jsonb_build_object('notes', planning->>'venueAndContacts', 'notesOnPrintouts', true)
  end
where planning ? 'venueAndContacts';

alter table event_planning enable trigger event_planning_set_updated_at;
