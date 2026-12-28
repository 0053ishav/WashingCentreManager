-- Soft-delete wash records so they can be restored from the Recycle Bin.
alter table public.wash_records
  add column deleted_at timestamptz;

create index wash_records_workspace_deleted_created_idx
  on public.wash_records (workspace_id, deleted_at, created_at desc);
