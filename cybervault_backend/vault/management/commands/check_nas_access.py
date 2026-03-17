"""
Check NAS access and list available paths
"""
from django.core.management.base import BaseCommand
from django.conf import settings
import os

class Command(BaseCommand):
    help = 'Check NAS access and list directories'

    def handle(self, *args, **options):
        nas_root = settings.MEDIA_ROOT
        
        self.stdout.write(f"Checking NAS access...")
        self.stdout.write(f"NAS Root: {nas_root}")
        
        # Check if path exists
        exists = os.path.exists(nas_root)
        self.stdout.write(f"Path exists: {exists}")
        
        if not exists:
            self.stdout.write(self.style.WARNING("\nPath doesn't exist. Trying to access..."))
            try:
                # Try to list - this might work even if exists() returns False for network paths
                items = os.listdir(nas_root)
                self.stdout.write(self.style.SUCCESS(f"✓ Can access! Found {len(items)} items:"))
                for item in items[:10]:  # Show first 10
                    item_path = os.path.join(nas_root, item)
                    is_dir = os.path.isdir(item_path)
                    self.stdout.write(f"  {'[DIR]' if is_dir else '[FILE]'} {item}")
            except Exception as e:
                self.stdout.write(self.style.ERROR(f"[X] Cannot access: {str(e)}"))
                self.stdout.write(self.style.WARNING("\nPossible solutions:"))
                self.stdout.write("  1. Map the network drive first")
                self.stdout.write("  2. Check network connectivity")
                self.stdout.write("  3. Verify credentials/permissions")
                self.stdout.write("  4. Try accessing via UNC path in Windows Explorer first")
        else:
            self.stdout.write(self.style.SUCCESS("✓ Path exists and is accessible"))
            try:
                items = os.listdir(nas_root)
                self.stdout.write(f"Found {len(items)} items in NAS root:")
                for item in items[:20]:  # Show first 20
                    item_path = os.path.join(nas_root, item)
                    is_dir = os.path.isdir(item_path)
                    size = ""
                    if is_dir:
                        try:
                            file_count = len([f for r, d, f in os.walk(item_path)][0][2] if os.walk(item_path) else [])
                            size = f" ({file_count} files)"
                        except:
                            pass
                    self.stdout.write(f"  {'[DIR]' if is_dir else '[FILE]'} {item}{size}")
            except Exception as e:
                self.stdout.write(self.style.ERROR(f"Error listing directory: {str(e)}"))

