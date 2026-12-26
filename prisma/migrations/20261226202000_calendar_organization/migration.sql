-- Optional presentation metadata. Previously connected calendars keep their existing sync settings.
ALTER TABLE "CalendarConnection"
  ADD COLUMN "provider" TEXT,
  ADD COLUMN "groupName" TEXT,
  ADD COLUMN "color" TEXT;
