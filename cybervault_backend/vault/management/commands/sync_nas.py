"""
Django management command for NAS synchronization
Can be run manually or scheduled as a cron job
"""

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone
from vault.sync_service import NASSyncService
import logging

logger = logging.getLogger(__name__)

class Command(BaseCommand):
    help = 'Synchronize database with NAS storage'

    def add_arguments(self, parser):
        parser.add_argument(
            '--type',
            type=str,
            default='incremental',
            choices=['full', 'incremental', 'file_check'],
            help='Type of synchronization to perform'
        )
        parser.add_argument(
            '--hours',
            type=int,
            default=1,
            help='Hours to look back for incremental sync'
        )
        parser.add_argument(
            '--case-id',
            type=int,
            help='Specific case ID to sync (for file_check type)'
        )
        parser.add_argument(
            '--verbose',
            action='store_true',
            help='Enable verbose output'
        )

    def handle(self, *args, **options):
        sync_type = options['type']
        hours = options['hours']
        case_id = options.get('case_id')
        verbose = options['verbose']

        if verbose:
            self.stdout.write(f"Starting {sync_type} sync...")

        try:
            sync_service = NASSyncService()
            sync_log = sync_service.start_sync(sync_type)

            if sync_type == 'full':
                results = sync_service.full_sync()
                self.stdout.write(
                    self.style.SUCCESS(
                        f"Full sync completed successfully. "
                        f"Files added: {results.get('files_added', 0)}, "
                        f"Files removed: {results.get('files_removed', 0)}, "
                        f"Files updated: {results.get('files_updated', 0)}"
                    )
                )
            elif sync_type == 'incremental':
                from datetime import timedelta
                since = timezone.now() - timedelta(hours=hours)
                results = sync_service.incremental_sync(since)
                self.stdout.write(
                    self.style.SUCCESS(
                        f"Incremental sync completed successfully. "
                        f"Files checked: {results.get('files_checked', 0)}, "
                        f"Files updated: {results.get('files_updated', 0)}"
                    )
                )
            elif sync_type == 'file_check':
                if not case_id:
                    raise CommandError("--case-id is required for file_check sync type")
                
                from vault.models import Case
                case = Case.objects.get(id=case_id)
                results = {"case_checked": case.case_name}
                
                for file_obj in case.files.all():
                    file_result = sync_service.verify_file_integrity(file_obj.id)
                    results[f"file_{file_obj.id}"] = file_result
                
                self.stdout.write(
                    self.style.SUCCESS(
                        f"File check completed for case: {case.case_name}"
                    )
                )

            if verbose:
                self.stdout.write(f"Sync log ID: {sync_log.id}")
                if results.get('errors'):
                    self.stdout.write(
                        self.style.WARNING(f"Errors encountered: {len(results['errors'])}")
                    )
                if results.get('warnings'):
                    self.stdout.write(
                        self.style.WARNING(f"Warnings: {len(results['warnings'])}")
                    )

        except Exception as e:
            error_msg = f"Sync failed: {str(e)}"
            logger.error(error_msg)
            raise CommandError(error_msg)
