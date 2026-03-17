"""
File System Watcher for Real-time NAS Monitoring
Monitors NAS directory for changes and triggers sync operations
"""

import os
import time
import logging
from pathlib import Path
from typing import Callable, Dict, Set
from django.conf import settings
from django.utils import timezone
from .sync_service import NASSyncService

logger = logging.getLogger(__name__)

class NASFileWatcher:
    """Real-time file system watcher for NAS monitoring"""
    
    def __init__(self, watch_path: str = None):
        self.watch_path = watch_path or settings.MEDIA_ROOT
        self.last_scan = {}
        self.is_running = False
        self.callbacks: Dict[str, Callable] = {}
        self.sync_service = NASSyncService()
        
    def add_callback(self, event_type: str, callback: Callable):
        """Add callback for specific event types"""
        if event_type not in self.callbacks:
            self.callbacks[event_type] = []
        self.callbacks[event_type].append(callback)
    
    def start_watching(self, interval: int = 30):
        """Start watching the NAS directory"""
        if self.is_running:
            logger.warning("File watcher is already running")
            return
            
        self.is_running = True
        logger.info(f"Starting file watcher for {self.watch_path}")
        
        try:
            while self.is_running:
                self._scan_directory()
                time.sleep(interval)
        except KeyboardInterrupt:
            logger.info("File watcher stopped by user")
        except Exception as e:
            logger.error(f"File watcher error: {str(e)}")
        finally:
            self.is_running = False
    
    def stop_watching(self):
        """Stop watching the NAS directory"""
        self.is_running = False
        logger.info("File watcher stopped")
    
    def _scan_directory(self):
        """Scan directory for changes"""
        try:
            current_files = self._get_file_list()
            
            # Check for new files
            new_files = set(current_files.keys()) - set(self.last_scan.keys())
            for file_path in new_files:
                self._trigger_callback('file_created', file_path, current_files[file_path])
            
            # Check for modified files
            for file_path, file_info in current_files.items():
                if file_path in self.last_scan:
                    last_info = self.last_scan[file_path]
                    if (file_info['size'] != last_info['size'] or 
                        file_info['modified'] != last_info['modified']):
                        self._trigger_callback('file_modified', file_path, file_info)
            
            # Check for deleted files
            deleted_files = set(self.last_scan.keys()) - set(current_files.keys())
            for file_path in deleted_files:
                self._trigger_callback('file_deleted', file_path, self.last_scan[file_path])
            
            self.last_scan = current_files
            
        except Exception as e:
            logger.error(f"Error scanning directory: {str(e)}")
    
    def _get_file_list(self) -> Dict[str, Dict]:
        """Get list of all files in the watch directory"""
        files = {}
        
        if not os.path.exists(self.watch_path):
            return files
        
        try:
            for root, dirs, filenames in os.walk(self.watch_path):
                for filename in filenames:
                    file_path = os.path.join(root, filename)
                    try:
                        stat = os.stat(file_path)
                        files[file_path] = {
                            'name': filename,
                            'size': stat.st_size,
                            'modified': stat.st_mtime,
                            'created': stat.st_ctime
                        }
                    except (OSError, IOError) as e:
                        logger.warning(f"Could not stat file {file_path}: {str(e)}")
                        
        except Exception as e:
            logger.error(f"Error walking directory {self.watch_path}: {str(e)}")
        
        return files
    
    def _trigger_callback(self, event_type: str, file_path: str, file_info: Dict):
        """Trigger callbacks for file events"""
        if event_type in self.callbacks:
            for callback in self.callbacks[event_type]:
                try:
                    callback(file_path, file_info)
                except Exception as e:
                    logger.error(f"Error in callback for {event_type}: {str(e)}")
    
    def on_file_created(self, file_path: str, file_info: Dict):
        """Handle file creation events"""
        logger.info(f"File created: {file_path}")
        # Trigger incremental sync for the affected case
        self._trigger_case_sync(file_path)
    
    def on_file_modified(self, file_path: str, file_info: Dict):
        """Handle file modification events"""
        logger.info(f"File modified: {file_path}")
        # Trigger incremental sync for the affected case
        self._trigger_case_sync(file_path)
    
    def on_file_deleted(self, file_path: str, file_info: Dict):
        """Handle file deletion events"""
        logger.info(f"File deleted: {file_path}")
        # Trigger incremental sync for the affected case
        self._trigger_case_sync(file_path)
    
    def _trigger_case_sync(self, file_path: str):
        """Trigger sync for the case containing the changed file"""
        try:
            # Extract case name from file path
            relative_path = os.path.relpath(file_path, self.watch_path)
            case_name = relative_path.split(os.sep)[0]
            
            # Find the case in database
            from .models import Case
            try:
                case = Case.objects.get(case_name=case_name)
                logger.info(f"Triggering sync for case: {case.case_name}")
                
                # Perform incremental sync for this case
                sync_log = self.sync_service.start_sync('incremental')
                results = self.sync_service.incremental_sync(
                    timezone.now() - timezone.timedelta(minutes=5)
                )
                sync_log.mark_completed()
                
            except Case.DoesNotExist:
                logger.warning(f"Case not found in database: {case_name}")
                
        except Exception as e:
            logger.error(f"Error triggering case sync: {str(e)}")


# Global file watcher instance
file_watcher = None

def start_file_watcher():
    """Start the global file watcher"""
    global file_watcher
    if file_watcher is None:
        file_watcher = NASFileWatcher()
        
        # Add event handlers
        file_watcher.add_callback('file_created', file_watcher.on_file_created)
        file_watcher.add_callback('file_modified', file_watcher.on_file_modified)
        file_watcher.add_callback('file_deleted', file_watcher.on_file_deleted)
        
        # Start watching in a separate thread
        import threading
        watcher_thread = threading.Thread(target=file_watcher.start_watching, daemon=True)
        watcher_thread.start()
        
        logger.info("File watcher started successfully")
    
    return file_watcher

def stop_file_watcher():
    """Stop the global file watcher"""
    global file_watcher
    if file_watcher:
        file_watcher.stop_watching()
        file_watcher = None
        logger.info("File watcher stopped")
