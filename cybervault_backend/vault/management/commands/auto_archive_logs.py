"""
Management command to automatically archive activity logs older than 90 days.
This should be run daily via cron job or scheduled task.
"""

from django.core.management.base import BaseCommand
from django.utils import timezone
from datetime import timedelta
from vault.models import ActivityLog


class Command(BaseCommand):
    help = 'Automatically archive activity logs older than 90 days'

    def add_arguments(self, parser):
        parser.add_argument(
            '--days',
            type=int,
            default=90,
            help='Number of days after which logs should be archived (default: 90)',
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what would be archived without actually archiving',
        )

    def handle(self, *args, **options):
        days = options['days']
        dry_run = options['dry_run']
        
        cutoff_date = timezone.now() - timedelta(days=days)
        
        # Find logs older than cutoff_date that are not yet archived
        logs_to_archive = ActivityLog.objects.filter(
            created_at__lt=cutoff_date,
            archived=False
        )
        
        count = logs_to_archive.count()
        
        if count == 0:
            self.stdout.write(
                self.style.SUCCESS(f'No logs older than {days} days found to archive.')
            )
            return
        
        if dry_run:
            self.stdout.write(
                self.style.WARNING(
                    f'DRY RUN: Would archive {count} log(s) older than {days} days (created before {cutoff_date.strftime("%Y-%m-%d %H:%M:%S")})'
                )
            )
            # Show sample of logs that would be archived
            sample = logs_to_archive[:5]
            for log in sample:
                self.stdout.write(
                    f'  - {log.action_type} by {log.user} at {log.created_at.strftime("%Y-%m-%d %H:%M:%S")}'
                )
            if count > 5:
                self.stdout.write(f'  ... and {count - 5} more')
            return
        
        # Archive the logs
        updated_count = logs_to_archive.update(
            archived=True,
            archived_at=timezone.now()
        )
        
        self.stdout.write(
            self.style.SUCCESS(
                f'Successfully archived {updated_count} log(s) older than {days} days.'
            )
        )
