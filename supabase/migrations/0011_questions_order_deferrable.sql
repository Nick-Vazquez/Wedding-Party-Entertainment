alter table questions drop constraint questions_event_id_order_key;
alter table questions add constraint questions_event_id_order_key unique (event_id, "order") deferrable initially deferred;
