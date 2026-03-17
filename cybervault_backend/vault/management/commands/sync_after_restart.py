"""
Sync command to sync all files from NAS to database
Useful for initial sync or after system restart
"""
from django.core.management.base import BaseCommand
from vault.sync_service import NASSyncService
from vault.models import Case, File
import os

class Command(BaseCommand):
    help = 'Sync all files from NAS after SMB1 is enabled'

    def handle(self, *args, **options):
        self.stdout.write("=" * 60)
        self.stdout.write("NAS Sync - After SMB1 Enable")
        self.stdout.write("=" * 60)
        
        # Test NAS access first
        from django.conf import settings
        nas_paths = [
            r"Z:\newvault",
            r"\\10.11.0.101\CyberVault\newvault"
        ]
        
        accessible_path = None
        for path in nas_paths:
            try:
                items = os.listdir(path)
                accessible_path = path
                self.stdout.write(self.style.SUCCESS(f"\n✓ NAS is accessible: {path}"))
                self.stdout.write(f"  Found {len(items)} case folders")
                break
            except Exception as e:
                self.stdout.write(self.style.WARNING(f"  Cannot access {path}: {str(e)[:100]}"))
        
        if not accessible_path:
            self.stdout.write(self.style.ERROR("\n[X] Cannot access NAS from any path"))
            self.stdout.write(self.style.WARNING("\nPlease ensure:"))
            self.stdout.write("  1. SMB1 is enabled (it is)")
            self.stdout.write("  2. System has been restarted")
            self.stdout.write("  3. Django server has been restarted")
            return
        
        # Run sync
        self.stdout.write(self.style.SUCCESS("\n=== Running Full Sync ==="))
        sync_service = NASSyncService()
        sync_log = sync_service.start_sync('full')
        
        try:
            results = sync_service.full_sync()
            
            self.stdout.write(self.style.SUCCESS("\nSync Results:"))
            self.stdout.write(f"  Files added: {results.get('files_added', 0)}")
            self.stdout.write(f"  Files updated: {results.get('files_updated', 0)}")
            self.stdout.write(f"  Files removed: {results.get('files_removed', 0)}")
            
            if results.get('errors'):
                self.stdout.write(self.style.WARNING(f"\n  Errors: {len(results['errors'])}"))
                for error in results['errors'][:3]:
                    self.stdout.write(f"    - {error[:100]}")
            
            # Show case status
            self.stdout.write(self.style.SUCCESS("\n=== Case File Counts ==="))
            for case in Case.objects.all().order_by('id'):
                file_count = case.files.count()
                status = self.style.SUCCESS if file_count > 0 else self.style.WARNING
                self.stdout.write(status(f"  Case {case.id} ({case.case_name}): {file_count} files"))
            
            self.stdout.write(self.style.SUCCESS("\n" + "=" * 60))
            self.stdout.write("Sync Complete!")
            self.stdout.write("=" * 60)
            
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"\nSync failed: {str(e)}"))
            import traceback
            self.stdout.write(traceback.format_exc())

