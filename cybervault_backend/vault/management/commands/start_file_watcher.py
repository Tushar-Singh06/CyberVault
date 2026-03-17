"""
Django management command to start the NAS file watcher
"""

from django.core.management.base import BaseCommand
from vault.file_watcher import start_file_watcher
import time
import signal
import sys

class Command(BaseCommand):
    help = 'Start the NAS file system watcher'

    def add_arguments(self, parser):
        parser.add_argument(
            '--interval',
            type=int,
            default=30,
            help='Scan interval in seconds (default: 30)'
        )

    def handle(self, *args, **options):
        interval = options['interval']
        
        def signal_handler(sig, frame):
            self.stdout.write(self.style.WARNING('\nStopping file watcher...'))
            sys.exit(0)
        
        signal.signal(signal.SIGINT, signal_handler)
        signal.signal(signal.SIGTERM, signal_handler)
        
        self.stdout.write(
            self.style.SUCCESS(f'Starting NAS file watcher with {interval}s interval...')
        )
        
        try:
            watcher = start_file_watcher()
            watcher.interval = interval
            
            # Keep the process running
            while True:
                time.sleep(1)
                
        except KeyboardInterrupt:
            self.stdout.write(self.style.WARNING('\nFile watcher stopped by user'))
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'File watcher error: {str(e)}'))
            raise
