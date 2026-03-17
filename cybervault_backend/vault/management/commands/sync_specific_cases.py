"""
Django management command to sync specific cases
Usage: python manage.py sync_specific_cases --case-ids 11,14,16,17
"""

from django.core.management.base import BaseCommand
from vault.sync_service import NASSyncService
from vault.models import Case
from django.conf import settings
import os
import logging

logger = logging.getLogger(__name__)

class Command(BaseCommand):
    help = 'Sync specific cases from NAS to database'

    def add_arguments(self, parser):
        parser.add_argument(
            '--case-ids',
            type=str,
            required=True,
            help='Comma-separated list of case IDs to sync (e.g., 11,14,16,17)'
        )
        parser.add_argument(
            '--verbose',
            action='store_true',
            help='Enable verbose output'
        )

    def handle(self, *args, **options):
        case_ids_str = options['case_ids']
        verbose = options['verbose']
        
        # Parse case IDs
        try:
            case_ids = [int(id.strip()) for id in case_ids_str.split(',')]
        except ValueError:
            self.stdout.write(self.style.ERROR('Invalid case IDs format. Use comma-separated integers.'))
            return
        
        self.stdout.write(f"NAS Root: {settings.MEDIA_ROOT}")
        self.stdout.write(f"NAS Root exists: {os.path.exists(settings.MEDIA_ROOT)}")
        
        # First, do a full sync to get all files
        self.stdout.write(self.style.SUCCESS("\n=== Starting Full Sync ==="))
        sync_service = NASSyncService()
        sync_log = sync_service.start_sync('full')
        results = sync_service.full_sync()
        
        self.stdout.write(f"\nFull Sync Results:")
        self.stdout.write(f"  Files added: {results.get('files_added', 0)}")
        self.stdout.write(f"  Files updated: {results.get('files_updated', 0)}")
        self.stdout.write(f"  Files removed: {results.get('files_removed', 0)}")
        self.stdout.write(f"  Folders added: {results.get('folders_added', 0)}")
        self.stdout.write(f"  Errors: {len(results.get('errors', []))}")
        
        if results.get('errors') and verbose:
            self.stdout.write(self.style.WARNING("\nErrors:"))
            for error in results['errors'][:10]:  # Show first 10 errors
                self.stdout.write(f"  - {error}")
        
        # Now check specific cases
        self.stdout.write(self.style.SUCCESS(f"\n=== Checking Specific Cases ==="))
        for case_id in case_ids:
            try:
                case = Case.objects.get(id=case_id)
                files_count = case.files.count()
                self.stdout.write(f"\nCase {case_id} ({case.case_name}):")
                self.stdout.write(f"  Files in DB: {files_count}")
                
                # Check if case folder exists on NAS (try multiple name variations)
                case_folder_name = "".join(c if c.isalnum() or c in (" ", "_", "-") else "_" for c in case.case_name)
                case_path = os.path.join(settings.MEDIA_ROOT, case_folder_name)
                
                # Also try exact case name
                case_path_exact = os.path.join(settings.MEDIA_ROOT, case.case_name)
                
                nas_path = None
                if os.path.exists(case_path):
                    nas_path = case_path
                elif os.path.exists(case_path_exact):
                    nas_path = case_path_exact
                
                if nas_path:
                    self.stdout.write(f"  NAS path found: {nas_path}")
                    
                    # Count files in NAS recursively
                    nas_files = []
                    try:
                        for root, dirs, files in os.walk(nas_path):
                            for file in files:
                                file_path = os.path.join(root, file)
                                nas_files.append(file_path)
                        
                        self.stdout.write(f"  Files on NAS: {len(nas_files)}")
                        
                        # Check which files are missing from DB
                        db_file_paths = set(case.files.values_list('file_path', flat=True))
                        missing_files = [f for f in nas_files if f not in db_file_paths]
                        
                        if missing_files:
                            self.stdout.write(self.style.WARNING(f"  Missing from DB: {len(missing_files)} files"))
                            if verbose:
                                for missing in missing_files[:10]:  # Show first 10
                                    self.stdout.write(f"    - {os.path.basename(missing)}")
                        else:
                            self.stdout.write(self.style.SUCCESS(f"  All NAS files are in DB ✓"))
                    except Exception as e:
                        self.stdout.write(self.style.ERROR(f"  Error scanning NAS: {str(e)}"))
                else:
                    self.stdout.write(self.style.WARNING(f"  NAS path not found (tried: {case_path}, {case_path_exact})"))
                    
            except Case.DoesNotExist:
                self.stdout.write(self.style.ERROR(f"\nCase {case_id}: NOT FOUND in database"))
            except Exception as e:
                self.stdout.write(self.style.ERROR(f"\nCase {case_id}: ERROR - {str(e)}"))
        
        self.stdout.write(self.style.SUCCESS("\n=== Sync Complete ==="))

