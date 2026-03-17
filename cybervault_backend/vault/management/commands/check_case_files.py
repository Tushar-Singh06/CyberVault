"""
Check files for a specific case in the database
"""
from django.core.management.base import BaseCommand
from vault.models import Case, File

class Command(BaseCommand):
    help = 'Check files for a specific case'

    def add_arguments(self, parser):
        parser.add_argument('case_id', type=int, help='Case ID to check')

    def handle(self, *args, **options):
        case_id = options['case_id']
        
        try:
            case = Case.objects.get(id=case_id)
            self.stdout.write(f"\nCase {case_id}: {case.case_name}")
            self.stdout.write("=" * 60)
            
            files = File.objects.filter(case=case)
            file_count = files.count()
            
            self.stdout.write(f"\nTotal files in database: {file_count}")
            
            if file_count > 0:
                self.stdout.write("\nFiles:")
                for f in files[:10]:  # Show first 10
                    self.stdout.write(f"  - {f.name}")
                    self.stdout.write(f"    Path: {f.file_path}")
                    self.stdout.write(f"    Case ID: {f.case.id}")
                    self.stdout.write("")
                
                if file_count > 10:
                    self.stdout.write(f"  ... and {file_count - 10} more files")
            else:
                self.stdout.write(self.style.WARNING("\nNo files found in database for this case"))
                
                # Check if files exist with wrong case_id
                all_files = File.objects.all()
                self.stdout.write(f"\nTotal files in database: {all_files.count()}")
                
                # Check files that might belong to this case by name
                self.stdout.write("\nChecking for potential matches...")
                for f in all_files[:20]:
                    if str(case_id) in f.file_path or case.case_name.lower() in f.file_path.lower():
                        self.stdout.write(f"  Potential match: {f.name}")
                        self.stdout.write(f"    Current case_id: {f.case.id}")
                        self.stdout.write(f"    Path: {f.file_path}")
                        
        except Case.DoesNotExist:
            self.stdout.write(self.style.ERROR(f"Case {case_id} does not exist"))

