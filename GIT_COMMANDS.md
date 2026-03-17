# Git Commands to Push and Pull

## On Development PC (where you are now):

```bash
# Check status
git status

# Add all changes
git add .

# Commit changes
git commit -m "Improve sync service: better case matching and case-specific sync"

# Push to remote
git push
```

## On Production Server (10.14.61.44):

```bash
# Pull latest code
git pull

# Run migrations (if any new ones)
cd cybervault_backend
python manage.py migrate

# Run sync for case 14 specifically (to test)
python manage.py shell
>>> from vault.models import Case
>>> from vault.sync_service import NASSyncService
>>> case = Case.objects.get(id=14)
>>> service = NASSyncService()
>>> results = service.sync_case(case)
>>> print(f"Files added: {results['files_added']}")
>>> exit()

# Or run full sync
python manage.py force_sync_all

# Start server
python manage.py runserver 0.0.0.0:8000
```

## What Changed:

1. **Improved case matching**: Now matches case names using:
   - Exact match
   - Sanitized match
   - Case-insensitive match
   - Partial match (if folder name contains case name or vice versa)

2. **Case-specific sync**: When `case_id` is provided in sync request, it only syncs that specific case (faster and more targeted)

3. **Better logging**: More detailed logs to help debug matching issues

## Testing:

After pulling on production, test case 14:
- Open frontend
- Go to case 14
- Sync should run automatically
- Files should appear

