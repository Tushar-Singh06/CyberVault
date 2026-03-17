"""
Force sync all cases - runs from Django server context where NAS is accessible
Usage: python manage.py force_sync_all
"""
from django.core.management.base import BaseCommand
from vault.sync_service import NASSyncService
from vault.models import Case, File
from django.conf import settings
import os
import logging

logger = logging.getLogger(__name__)

class Command(BaseCommand):
    help = 'Force sync all cases from NAS to database'

    def add_arguments(self, parser):
        parser.add_argument(
            '--case-ids',
            type=str,
            help='Comma-separated list of specific case IDs (optional)'
        )

    def handle(self, *args, **options):
        case_ids_str = options.get('case_ids')
        
        if case_ids_str:
            try:
                case_ids = [int(id.strip()) for id in case_ids_str.split(',')]
                cases = Case.objects.filter(id__in=case_ids)
            except ValueError:
                self.stdout.write(self.style.ERROR('Invalid case IDs format.'))
                return
        else:
            cases = Case.objects.all()
        
        self.stdout.write(self.style.SUCCESS("=" * 60))
        self.stdout.write("FORCE SYNC - All Cases")
        self.stdout.write("=" * 60)
        
        self.stdout.write(f"\nNAS Root: {settings.MEDIA_ROOT}")
        
        # Check NAS access
        try:
            # Try to access NAS - even if os.path.exists returns False for network paths
            test_access = os.listdir(settings.MEDIA_ROOT)
            self.stdout.write(self.style.SUCCESS(f"✓ NAS is accessible"))
            self.stdout.write(f"  Found {len(test_access)} items in root")
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"X Cannot access NAS: {str(e)}"))
            self.stdout.write(self.style.WARNING("\nNote: If files are being uploaded successfully,"))
            self.stdout.write(self.style.WARNING("the server CAN access NAS. This might be a path issue."))
            # Continue anyway - the sync service will handle it
        
        # Run full sync
        self.stdout.write(self.style.SUCCESS("\n=== Running Full Sync ==="))
        sync_service = NASSyncService()
        sync_log = sync_service.start_sync('full')
        
        try:
            results = sync_service.full_sync()
            
            self.stdout.write(self.style.SUCCESS("\nFull Sync Results:"))
            self.stdout.write(f"  Files added: {results.get('files_added', 0)}")
            self.stdout.write(f"  Files updated: {results.get('files_updated', 0)}")
            self.stdout.write(f"  Files removed: {results.get('files_removed', 0)}")
            self.stdout.write(f"  Folders added: {results.get('folders_added', 0)}")
            
            if results.get('errors'):
                self.stdout.write(self.style.WARNING(f"\n  Errors: {len(results['errors'])}"))
                for error in results['errors'][:5]:
                    self.stdout.write(f"    - {error}")
            
            # Check each case
            self.stdout.write(self.style.SUCCESS(f"\n=== Case Status ==="))
            for case in cases:
                file_count = case.files.count()
                self.stdout.write(f"\nCase {case.id} ({case.case_name}):")
                self.stdout.write(f"  Files in DB: {file_count}")
                
                if file_count == 0:
                    self.stdout.write(self.style.WARNING("  [WARNING] No files in database"))
                else:
                    self.stdout.write(self.style.SUCCESS(f"  [OK] {file_count} files found"))
            
            self.stdout.write(self.style.SUCCESS("\n" + "=" * 60))
            self.stdout.write("Sync Complete!")
            self.stdout.write("=" * 60)
            
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"\nSync failed: {str(e)}"))
            import traceback
            self.stdout.write(traceback.format_exc())

