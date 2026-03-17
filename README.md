# CyberVault - Digital Evidence Management System

A comprehensive digital evidence management system for law enforcement, built with Django REST Framework backend and React TypeScript frontend.

## Architecture

- **Backend**: Django REST Framework (Python)
- **Frontend**: React + TypeScript + Vite
- **Database**: SQLite
- **Storage**: NAS (Network Attached Storage)
- **Authentication**: JWT (JSON Web Tokens)

## Server Configuration

- **Application Server**: 10.14.61.44
- **NAS**: \\10.11.0.101\CyberVault (mapped as Z: drive on application server)
- **Files Location**: Z:\newvault

## Setup

### Backend Setup

1. Install dependencies:
   ```bash
   cd cybervault_backend
   pip install -r requirements.txt
   ```

2. Run migrations:
   ```bash
   python manage.py migrate
   ```

3. Create superuser:
   ```bash
   python manage.py createsuperuser
   ```

4. Start server:
   ```bash
   python manage.py runserver 0.0.0.0:8000
   ```

### Frontend Setup

1. Install dependencies:
   ```bash
   cd CyberVault_Frontend
   npm install
   ```

2. Configure API URL in `.env`:
   ```
   VITE_API_BASE_URL=http://10.14.61.44:8000/api
   ```

3. Start development server:
   ```bash
   npm run dev
   ```

## NAS Synchronization

The system automatically syncs files from NAS to the database. On the application server (10.14.61.44), the Z: drive is already mapped, so sync will work automatically.

### Manual Sync

Run full sync:
```bash
python manage.py force_sync_all
```

Or sync specific cases:
```bash
python manage.py sync_specific_cases --case-ids 1,2,3
```

### Sync via API

The frontend automatically triggers sync when viewing case details. You can also trigger sync via API:

```http
POST /api/cases/sync/
Authorization: Bearer <token>
Content-Type: application/json

{
  "sync_type": "incremental",
  "case_id": 1,
  "hours": 24
}
```

## Production Deployment

1. **On Application Server (10.14.61.44)**:
   - Ensure Z: drive is mapped to \\10.11.0.101\CyberVault
   - Pull latest code from git
   - Run migrations: `python manage.py migrate`
   - Start Django server: `python manage.py runserver 0.0.0.0:8000`
   - Run initial sync: `python manage.py force_sync_all`

2. **Frontend**:
   - Build for production: `npm run build`
   - Serve static files or deploy to web server

## Environment Variables

### Backend (.env)
- `SECRET_KEY`: Django secret key
- `DEBUG`: Set to False in production
- `ALLOWED_HOSTS`: Comma-separated list of allowed hosts
- `MEDIA_ROOT`: NAS path (default: \\10.11.0.101\CyberVault\newvault)

### Frontend (.env)
- `VITE_API_BASE_URL`: Backend API URL

## Management Commands

- `python manage.py force_sync_all`: Sync all cases from NAS
- `python manage.py sync_specific_cases --case-ids 1,2,3`: Sync specific cases
- `python manage.py check_nas_access`: Check NAS accessibility
- `python manage.py sync_after_restart`: Sync after system restart

## Notes

- The sync service automatically tries Z:\newvault first, then falls back to UNC path
- Files are stored on NAS, database only stores metadata
- Sync runs automatically when viewing case details in frontend

