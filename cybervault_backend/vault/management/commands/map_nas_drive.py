"""
Map NAS drive on Windows server
Run this as Administrator to map Z: drive for the server
"""
from django.core.management.base import BaseCommand
import subprocess
import sys

class Command(BaseCommand):
    help = 'Map NAS drive to Z: (requires Administrator privileges)'

    def handle(self, *args, **options):
        nas_path = r"\\10.11.0.101\CyberVault"
        drive_letter = "Z:"
        
        self.stdout.write("=" * 60)
        self.stdout.write("Map NAS Drive")
        self.stdout.write("=" * 60)
        
        self.stdout.write(f"\nMapping {nas_path} to {drive_letter}...")
        self.stdout.write(self.style.WARNING("Note: This requires Administrator privileges"))
        
        try:
            # Map the drive
            # net use Z: \\10.11.0.101\CyberVault /persistent:yes
            result = subprocess.run(
                ["net", "use", f"{drive_letter}", nas_path, "/persistent:yes"],
                capture_output=True,
                text=True,
                check=False
            )
            
            if result.returncode == 0:
                self.stdout.write(self.style.SUCCESS(f"✓ Successfully mapped {drive_letter} to {nas_path}"))
                self.stdout.write("\nThe sync service will now use Z:\\newvault")
            else:
                self.stdout.write(self.style.ERROR(f"✗ Failed to map drive"))
                self.stdout.write(f"Error: {result.stderr}")
                self.stdout.write(self.style.WARNING("\nTry running as Administrator:"))
                self.stdout.write(f"  net use {drive_letter} {nas_path} /persistent:yes")
                
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Error: {str(e)}"))
            self.stdout.write(self.style.WARNING("\nManual steps:"))
            self.stdout.write("1. Open Command Prompt as Administrator")
            self.stdout.write(f"2. Run: net use {drive_letter} {nas_path} /persistent:yes")
            self.stdout.write("3. Restart Django server")

