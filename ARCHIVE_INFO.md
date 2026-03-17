# Activity Log Archive Information

## Where Archives Are Stored

**Archived logs are stored in the same database table (`ActivityLog`) as active logs.**

- **Database Location**: `cybervault_backend/db.sqlite3` (or the database specified in your settings)
- **Storage Method**: When logs are archived, they remain in the database but are marked with:
  - `archived = True`
  - `archived_at = [timestamp]`

**Important**: Archived logs are NOT deleted or moved to a separate file. They remain in the database but are automatically filtered out from the frontend view. They can still be accessed via Django admin or direct database queries if needed.

## Automatic Archiving

Logs are automatically archived after **90 days** via a scheduled task. This happens silently in the background - users do not see any archive options in the frontend.

## Setting Up Automatic Archiving

### Option 1: Cron Job (Linux/Unix)

Add this to your crontab to run daily at 2 AM:

```bash
# Edit crontab
crontab -e

# Add this line:
0 2 * * * cd /path/to/Cyber_Vault_Production_10.14.61.44/cybervault_backend && python manage.py auto_archive_logs
```

### Option 2: Windows Task Scheduler

1. Open Task Scheduler
2. Create a new task
3. Set trigger to "Daily" at 2:00 AM
4. Set action to run:
   ```
   cd C:\path\to\Cyber_Vault_Production_10.14.61.44\cybervault_backend
   python manage.py auto_archive_logs
   ```

### Option 3: Manual Testing

You can test the archiving command manually:

```bash
cd cybervault_backend
python manage.py auto_archive_logs

# Dry run (see what would be archived without actually archiving):
python manage.py auto_archive_logs --dry-run

# Custom days (e.g., 30 days):
python manage.py auto_archive_logs --days 30
```

## Accessing Archived Logs

Archived logs can still be accessed via:

1. **Django Admin**: Filter by `archived = True`
2. **Direct Database Query**: 
   ```python
   from vault.models import ActivityLog
   archived_logs = ActivityLog.objects.filter(archived=True)
   ```
3. **API** (if needed): Add `?archived=true` parameter to the activity-logs endpoint (though this is hidden from frontend users)

## Summary

- ✅ Archives are stored in the database (`db.sqlite3`)
- ✅ Archives are automatic after 90 days
- ✅ No archive/delete options shown to users in frontend
- ✅ Archived logs remain accessible via admin/database
- ✅ Set up a cron job or scheduled task to run `auto_archive_logs` daily
