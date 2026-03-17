"""
Simple NAS-Database Synchronization Service
Scans NAS and adds all files to database
"""

import os
import logging
from typing import Dict, List
from django.conf import settings
from django.utils import timezone
from django.db import models
from .models import Case, File, Folder, SyncLog

logger = logging.getLogger(__name__)

class NASSyncService:
    """Simple NAS-Database synchronization service"""
    
    def __init__(self):
        # Try Z: drive first (mapped drive), then fall back to UNC path
        self.nas_root = self._get_accessible_nas_path()
        self.sync_log = None
    
    def _get_accessible_nas_path(self):
        """Get accessible NAS path - try Z: drive first, then UNC"""
        # Try mapped Z: drive first (if available on server)
        z_drive_path = r"Z:\newvault"
        try:
            # Test if we can list the directory
            test_list = os.listdir(z_drive_path)
            logger.info(f"Using mapped drive: {z_drive_path} ({len(test_list)} items found)")
            return z_drive_path
        except Exception as e:
            logger.debug(f"Z: drive not accessible: {str(e)}")
        
        # Fall back to UNC path from settings
        unc_path = settings.MEDIA_ROOT
        logger.info(f"Using UNC path: {unc_path}")
        return unc_path
        
    def start_sync(self, sync_type: str = 'full') -> SyncLog:
        """Start a new synchronization operation"""
        self.sync_log = SyncLog.objects.create(
            sync_type=sync_type,
            status='started'
        )
        logger.info(f"Started {sync_type} sync with ID: {self.sync_log.id}")
        return self.sync_log
    
    def sync_case(self, case: Case) -> Dict:
        """Sync files for a specific case"""
        results = {
            'files_added': 0,
            'files_updated': 0,
            'files_removed': 0,
            'errors': [],
            'warnings': []
        }
        
        try:
            # Try to find case folder on NAS
            case_folder_name = case.case_name
            sanitized_name = self._sanitize_name(case.case_name)
            
            # Check all folders and match - prioritize exact matches
            case_folder_path = None
            best_match_score = 0
            best_match_path = None
            
            try:
                nas_folders = os.listdir(self.nas_root)
                logger.info(f"Searching for case folder '{case.case_name}' among {len(nas_folders)} folders in {self.nas_root}")
                
                for folder_name in nas_folders:
                    folder_path = os.path.join(self.nas_root, folder_name)
                    if not os.path.isdir(folder_path):
                        continue
                    
                    # Try to match - multiple strategies with priority scoring
                    folder_lower = folder_name.lower().strip()
                    case_lower = case.case_name.lower().strip()
                    sanitized_lower = sanitized_name.lower().strip()
                    
                    match_score = 0
                    
                    # Priority 1: Exact match (highest priority)
                    if folder_name == case_folder_name or folder_name == sanitized_name:
                        match_score = 100
                        logger.info(f"Exact match found: '{folder_name}' for case '{case.case_name}'")
                    # Priority 2: Case-insensitive exact match
                    elif folder_lower == case_lower or folder_lower == sanitized_lower:
                        match_score = 90
                        logger.info(f"Case-insensitive exact match: '{folder_name}' for case '{case.case_name}'")
                    # Priority 3: Folder name equals case name (exact match after normalization)
                    # This handles cases where folder might have slight differences
                    elif folder_name.strip() == case.case_name.strip():
                        match_score = 95
                        logger.info(f"Normalized exact match: '{folder_name}' for case '{case.case_name}'")
                    # Priority 4: Folder name starts with case name followed by space or end (not just contains)
                    # Only match if folder starts with case name + space (e.g., "FIR 60 dated" matches "FIR 60")
                    elif (folder_lower.startswith(case_lower + " ") or 
                          folder_lower.startswith(sanitized_lower + " ")):
                        # Check if this is a reasonable match (not too different in length)
                        length_ratio = len(folder_name) / max(len(case.case_name), 1)
                        if length_ratio < 2.0:  # Folder name not more than 2x longer
                            match_score = 70
                            logger.info(f"Starts-with match: '{folder_name}' for case '{case.case_name}'")
                        else:
                            match_score = 50  # Too different in length, lower priority
                            logger.info(f"Starts-with match but too different length: '{folder_name}' for case '{case.case_name}'")
                    # Priority 5: Case name starts with folder name (folder is shorter/partial)
                    elif (case_lower.startswith(folder_lower + " ") or 
                          sanitized_lower.startswith(folder_lower + " ")):
                        match_score = 60
                        logger.info(f"Reverse starts-with match: '{folder_name}' for case '{case.case_name}'")
                    # Priority 6: Contains match (lowest priority, only if no better match)
                    elif sanitized_lower in folder_lower or folder_lower in sanitized_lower:
                        match_score = 20  # Very low priority
                        logger.info(f"Contains match (very low priority): '{folder_name}' for case '{case.case_name}'")
                    
                    # Keep track of best match
                    if match_score > best_match_score:
                        best_match_score = match_score
                        best_match_path = folder_path
                        logger.info(f"New best match (score {match_score}): '{folder_name}'")
                    
                    # If we found an exact match, use it immediately
                    if match_score >= 90:
                        case_folder_path = folder_path
                        logger.info(f"Using exact match: '{folder_name}' for case '{case.case_name}'")
                        break
                
                # If no exact match found, use the best match we found
                if not case_folder_path and best_match_path:
                    if best_match_score >= 70:  # Only use if it's a good match (starts-with or better)
                        case_folder_path = best_match_path
                        logger.info(f"Using best match (score {best_match_score}): {best_match_path}")
                    else:
                        logger.warning(f"Best match score ({best_match_score}) too low, rejecting. Need exact or starts-with match.")
                        logger.warning(f"Available folders: {', '.join([f for f in nas_folders if os.path.isdir(os.path.join(self.nas_root, f))])}")
            except Exception as e:
                error_msg = f"Cannot list NAS directory: {str(e)}"
                logger.error(error_msg)
                results['errors'].append(error_msg)
                return results
            
            if not case_folder_path:
                warning_msg = f"Case folder for '{case.case_name}' not found on NAS. Searched in: {self.nas_root}"
                logger.warning(warning_msg)
                results['warnings'].append(warning_msg)
                return results
            
            # Verify the folder exists and is accessible
            if not os.path.exists(case_folder_path):
                error_msg = f"Case folder path does not exist: {case_folder_path}"
                logger.error(error_msg)
                results['errors'].append(error_msg)
                return results
            
            if not os.path.isdir(case_folder_path):
                error_msg = f"Case folder path is not a directory: {case_folder_path}"
                logger.error(error_msg)
                results['errors'].append(error_msg)
                return results
            
            logger.info(f"Verified case folder exists and is accessible: {case_folder_path}")
            
            # Scan and add files for this case (recursively scans all subdirectories)
            logger.info(f"Syncing case {case.id} ({case.case_name}) from {case_folder_path}")
            files_found = self._scan_and_add_files(case, case_folder_path, results)
            logger.info(f"Synced {files_found} files for case {case.id}")
            
            # ✅ Remove files from DB that no longer exist on NAS
            removed_count = self._remove_deleted_files(case, case_folder_path, results)
            logger.info(f"Removed {removed_count} deleted files for case {case.id}")
            
            # Update sync log if available
            if self.sync_log:
                self.sync_log.files_added = results.get('files_added', 0)
                self.sync_log.files_updated = results.get('files_updated', 0)
                self.sync_log.files_removed = results.get('files_removed', 0)
                self.sync_log.files_checked = results.get('files_added', 0) + results.get('files_updated', 0)
                if results.get('errors'):
                    for error in results['errors']:
                        self.sync_log.add_error(error)
                if results.get('warnings'):
                    for warning in results['warnings']:
                        self.sync_log.add_warning(warning)
            
            return results
            
        except Exception as e:
            logger.error(f"Sync case failed: {str(e)}", exc_info=True)
            results['errors'].append(f"Sync failed: {str(e)}")
            return results
    
    def full_sync(self) -> Dict:
        """Simple sync: scan NAS and add all files to database"""
        try:
            self.sync_log.status = 'in_progress'
            self.sync_log.save()
            
            results = {
                'files_added': 0,
                'files_updated': 0,
                'files_removed': 0,
                'errors': []
            }
            
            # Try to access NAS - try multiple paths if first fails
            nas_accessible = False
            test_list = []
            
            # Try current path
            try:
                test_list = os.listdir(self.nas_root)
                nas_accessible = True
                logger.info(f"NAS root is accessible: {self.nas_root} ({len(test_list)} items)")
            except Exception as e:
                error_msg = f"Cannot access {self.nas_root}: {str(e)}"
                logger.warning(error_msg)
                
                # Try Z: drive as fallback
                z_drive_path = r"Z:\newvault"
                if self.nas_root != z_drive_path:
                    try:
                        logger.info(f"Trying fallback path: {z_drive_path}")
                        test_list = os.listdir(z_drive_path)
                        self.nas_root = z_drive_path
                        nas_accessible = True
                        logger.info(f"Using fallback path: {z_drive_path} ({len(test_list)} items)")
                    except Exception as e2:
                        logger.warning(f"Fallback path also failed: {str(e2)}")
            
            if not nas_accessible:
                error_msg = (
                    f"NAS is not accessible. Tried:\n"
                    f"  1. {self.nas_root}\n"
                    f"  2. Z:\\newvault\n\n"
                    f"Error: SMB1 protocol required but disabled for security.\n"
                    f"Solutions:\n"
                    f"  1. Enable SMB1 on the server (not recommended for security)\n"
                    f"  2. Configure NAS to use SMB2/SMB3\n"
                    f"  3. Map Z: drive on the server machine\n"
                    f"  4. Use a different network path that supports SMB2+"
                )
                logger.error(error_msg)
                results['errors'].append(error_msg)
                self.sync_log.status = 'failed'
                self.sync_log.add_error(error_msg)
                self.sync_log.save()
                return results
            
            # Get all cases from database
            db_cases = {case.id: case for case in Case.objects.all()}
            
            # Create mapping: sanitized case name -> case object
            case_map = {}
            for case in db_cases.values():
                sanitized = self._sanitize_name(case.case_name)
                case_map[sanitized] = case
                # Also map exact name
                case_map[case.case_name] = case
            
            # Scan NAS root for case folders
            logger.info(f"Scanning NAS root: {self.nas_root}")
            
            try:
                nas_folders = os.listdir(self.nas_root)
            except Exception as e:
                error_msg = f"Cannot list NAS directory: {str(e)}"
                logger.error(error_msg)
                results['errors'].append(error_msg)
                self.sync_log.status = 'failed'
                self.sync_log.add_error(error_msg)
                self.sync_log.save()
                return results
            
            # Process each folder in NAS root
            for folder_name in nas_folders:
                folder_path = os.path.join(self.nas_root, folder_name)
                
                # Skip if not a directory
                if not os.path.isdir(folder_path):
                    continue
                
                # Skip OSINT folder (handled separately)
                if folder_name.upper() == "OSINT":
                    continue
                
                # Try to find matching case - improved matching
                case = None
                
                # Try exact match
                if folder_name in case_map:
                    case = case_map[folder_name]
                # Try sanitized match
                elif self._sanitize_name(folder_name) in case_map:
                    case = case_map[self._sanitize_name(folder_name)]
                # Try case-insensitive match
                else:
                    folder_lower = folder_name.lower().strip()
                    for case_name, case_obj in case_map.items():
                        if case_name.lower().strip() == folder_lower:
                            case = case_obj
                            break
                        # Try partial match (folder name contains case name or vice versa)
                        sanitized_case = self._sanitize_name(case_name).lower().strip()
                        if sanitized_case in folder_lower or folder_lower in sanitized_case:
                            case = case_obj
                            logger.info(f"Matched case '{case_name}' to folder '{folder_name}' via partial match")
                            break
                
                if not case:
                    # Case folder exists on NAS but not in DB - log warning
                    warning_msg = f"Case folder '{folder_name}' exists on NAS but not in database"
                    logger.warning(warning_msg)
                    if self.sync_log:
                        self.sync_log.add_warning(warning_msg, folder_path)
                    continue
                
                # Recursively scan case folder for files
                logger.info(f"Scanning case folder: {folder_name} (Case ID: {case.id})")
                files_found = self._scan_and_add_files(case, folder_path, results)
                logger.info(f"Found {files_found} files in {folder_name}")
                
                # ✅ Remove files from DB that no longer exist on NAS
                removed_count = self._remove_deleted_files(case, folder_path, results)
                if removed_count > 0:
                    logger.info(f"Removed {removed_count} deleted files from case {case.id}")
            
            # Update sync log
            self.sync_log.files_added = results['files_added']
            self.sync_log.files_updated = results['files_updated']
            self.sync_log.files_removed = results['files_removed']
            self.sync_log.files_checked = results['files_added'] + results['files_updated']
            self.sync_log.save()
            
            self.sync_log.mark_completed()
            
            logger.info(f"Sync completed: {results['files_added']} added, {results['files_updated']} updated")
            return results
            
        except Exception as e:
            logger.error(f"Sync failed: {str(e)}", exc_info=True)
            if self.sync_log:
                self.sync_log.status = 'failed'
                self.sync_log.add_error(f"Sync failed: {str(e)}")
                self.sync_log.save()
            raise
    
    def _scan_and_add_files(self, case: Case, root_path: str, results: Dict) -> int:
        """Recursively scan directory and add files to database"""
        files_count = 0
        
        try:
            logger.info(f"Scanning directory: {root_path} for case {case.id} ({case.case_name})")
            # Check if path exists
            if not os.path.exists(root_path):
                error_msg = f"Directory does not exist: {root_path}"
                logger.error(error_msg)
                results['errors'].append(error_msg)
                return files_count
            
            if not os.path.isdir(root_path):
                error_msg = f"Path is not a directory: {root_path}"
                logger.error(error_msg)
                results['errors'].append(error_msg)
                return files_count
            
            # List files directly in root first
            try:
                root_files = [f for f in os.listdir(root_path) if os.path.isfile(os.path.join(root_path, f))]
                logger.info(f"Found {len(root_files)} files directly in root: {root_path}")
                for f in root_files[:5]:  # Log first 5 files
                    logger.info(f"  - {f}")
            except Exception as e:
                logger.warning(f"Could not list root directory: {str(e)}")
            
            for root, dirs, files in os.walk(root_path):
                logger.info(f"Scanning subdirectory: {root}, found {len(files)} files, {len(dirs)} subdirectories")
                for file_name in files:
                    file_path = os.path.join(root, file_name)
                    
                    try:
                        # Get file info
                        file_size = os.path.getsize(file_path)
                        file_type = self._get_file_type(file_path)
                        logger.info(f"Processing file: {file_name} (size: {file_size}, path: {file_path})")
                        
                        # Normalize file path for comparison (handle Windows path separators)
                        normalized_path = os.path.normpath(file_path)
                        
                        # Check if file already exists in database (try both normalized and original)
                        existing_file = File.objects.filter(
                            models.Q(file_path=file_path) | 
                            models.Q(file_path=normalized_path)
                        ).first()
                        
                        if existing_file:
                            logger.info(f"File already exists in DB: {file_name} (ID: {existing_file.id})")
                            # Update if size changed
                            if existing_file.size != file_size:
                                existing_file.size = file_size
                                existing_file.save()
                                results['files_updated'] += 1
                                logger.info(f"Updated file: {file_name} (size changed from {existing_file.size} to {file_size})")
                        else:
                            logger.info(f"File not in DB, adding: {file_name}")
                            # Determine folder
                            folder = None
                            file_dir = os.path.dirname(file_path)
                            
                            # Check if file is in a subfolder (not directly in case root folder)
                            # root_path is the actual case folder path found on NAS
                            if file_dir != root_path:
                                # File is in a subfolder - get or create folder
                                folder_name = os.path.basename(file_dir)
                                logger.info(f"File is in subfolder: {folder_name}")
                                folder, created = Folder.objects.get_or_create(
                                    case=case,
                                    path=file_dir,
                                    defaults={'name': folder_name}
                                )
                                if created:
                                    logger.info(f"Created new folder: {folder_name}")
                            
                            # Create file record (use normalized path)
                            file_obj = File.objects.create(
                                case=case,
                                folder=folder,
                                name=file_name,
                                file_path=normalized_path,
                                size=file_size,
                                file_type=file_type
                            )
                            results['files_added'] += 1
                            files_count += 1
                            logger.info(f"Successfully added file: {file_name} (ID: {file_obj.id}) to case {case.case_name}")
                    
                    except Exception as e:
                        error_msg = f"Error processing file {file_path}: {str(e)}"
                        logger.error(error_msg, exc_info=True)
                        results['errors'].append(error_msg)
                        if self.sync_log:
                            self.sync_log.add_error(error_msg, file_path)
        
        except Exception as e:
            error_msg = f"Error scanning directory {root_path}: {str(e)}"
            logger.error(error_msg)
            results['errors'].append(error_msg)
            if self.sync_log:
                self.sync_log.add_error(error_msg, root_path)
        
        return files_count
    
    def _remove_deleted_files(self, case: Case, case_folder_path: str, results: Dict) -> int:
        """Remove files from database that no longer exist on NAS"""
        removed_count = 0
        
        try:
            # Get all files in database for this case
            db_files = File.objects.filter(case=case)
            logger.info(f"Checking {db_files.count()} files in database for case {case.id}")
            
            # Build set of all file paths that exist on NAS
            nas_file_paths = set()
            try:
                for root, dirs, files in os.walk(case_folder_path):
                    for file_name in files:
                        file_path = os.path.join(root, file_name)
                        nas_file_paths.add(file_path)
            except Exception as e:
                error_msg = f"Error scanning NAS for deleted files: {str(e)}"
                logger.error(error_msg)
                results['errors'].append(error_msg)
                return removed_count
            
            logger.info(f"Found {len(nas_file_paths)} files on NAS for case {case.id}")
            
            # Check each database file - if it doesn't exist on NAS, delete it
            for db_file in db_files:
                if db_file.file_path not in nas_file_paths:
                    # File exists in DB but not on NAS - delete from DB
                    logger.info(f"Removing deleted file from DB: {db_file.name} (path: {db_file.file_path})")
                    try:
                        db_file.delete()
                        removed_count += 1
                        results['files_removed'] += 1
                    except Exception as e:
                        error_msg = f"Error deleting file {db_file.name} from DB: {str(e)}"
                        logger.error(error_msg)
                        results['errors'].append(error_msg)
            
            if removed_count > 0:
                logger.info(f"Removed {removed_count} files from database that no longer exist on NAS")
            
        except Exception as e:
            error_msg = f"Error removing deleted files: {str(e)}"
            logger.error(error_msg, exc_info=True)
            results['errors'].append(error_msg)
        
        return removed_count
    
    def incremental_sync(self, since=None) -> Dict:
        """Simple incremental sync - just do a full sync"""
        return self.full_sync()
    
    def verify_file_integrity(self, file_id: int) -> Dict:
        """Verify a specific file's integrity"""
        try:
            file_obj = File.objects.get(id=file_id)
            
            if not os.path.exists(file_obj.file_path):
                return {
                    'status': 'missing',
                    'message': 'File not found on NAS',
                    'file_path': file_obj.file_path
                }
            
            nas_size = os.path.getsize(file_obj.file_path)
            if nas_size != file_obj.size:
                file_obj.size = nas_size
                file_obj.save()
                return {
                    'status': 'updated',
                    'message': f'File size updated: {nas_size} bytes',
                    'size': nas_size
                }
            
            return {
                'status': 'verified',
                'message': 'File integrity verified',
                'size': nas_size
            }
            
        except File.DoesNotExist:
            return {
                'status': 'not_found',
                'message': 'File not found in database'
            }
        except Exception as e:
            return {
                'status': 'error',
                'message': f'Verification failed: {str(e)}'
            }
    
    def _sanitize_name(self, name: str) -> str:
        """Sanitize name for filesystem compatibility"""
        return "".join(c if c.isalnum() or c in (" ", "_", "-") else "_" for c in name)
    
    def _get_file_type(self, file_path: str) -> str:
        """Determine file type from extension"""
        ext = os.path.splitext(file_path)[1].lower()
        type_map = {
            '.pdf': 'application/pdf',
            '.doc': 'application/msword',
            '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            '.xls': 'application/vnd.ms-excel',
            '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.mp4': 'video/mp4',
            '.avi': 'video/x-msvideo',
            '.zip': 'application/zip',
            '.7z': 'application/x-7z-compressed',
            '.rar': 'application/x-rar-compressed',
            '.apk': 'application/vnd.android.package-archive',
            '.exe': 'application/x-msdownload',
            '.txt': 'text/plain',
            '.xml': 'application/xml',
            '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        }
        return type_map.get(ext, 'application/octet-stream')
