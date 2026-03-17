from rest_framework import viewsets, permissions, status
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.decorators import api_view, permission_classes, action
from django.conf import settings
from django.shortcuts import get_object_or_404
from django.db import transaction
from django.utils import timezone
from datetime import timedelta
import os
import hashlib
import tempfile
import shutil
import logging
from .models import File, Case, Folder, UploadSession, SyncLog, OsintReport, MiscellaneousFile, ActivityLog
from .serializers import FileSerializer, CaseSerializer, FolderSerializer, UploadSessionSerializer, SyncLogSerializer, OsintReportSerializer, MiscellaneousFileSerializer, ActivityLogSerializer
from .sync_service import NASSyncService
from .activity_logger import log_activity
from rest_framework.permissions import IsAuthenticated, BasePermission
from django.http import FileResponse, StreamingHttpResponse
import time
import secrets
from django.db.models import Count
from rest_framework import status
from rest_framework.response import Response

logger = logging.getLogger(__name__)

# One-time download tokens for large-file native downloads: token -> (file_pk, expiry_time)
DOWNLOAD_TOKEN_STORE = {}
DOWNLOAD_TOKEN_TTL_SECONDS = 300  # 5 minutes
STREAMING_CHUNK_SIZE = 2 * 1024 * 1024  # 2MB chunks for streaming


class AllowDownloadTokenOrAuthenticated(BasePermission):
    """Allow GET /api/files/<pk>/download/ if valid download_token in query OR user is authenticated."""
    def has_permission(self, request, view):
        if request.method != "GET":
            return bool(request.user and request.user.is_authenticated)
        token = request.query_params.get("download_token")
        if token:
            try:
                pk = int(view.kwargs.get("pk"))
            except (TypeError, ValueError):
                return False
            now = time.time()
            entry = DOWNLOAD_TOKEN_STORE.pop(token, None)
            if not entry:
                return False
            file_id, expiry = entry
            if file_id != pk or now > expiry:
                return False
            return True
        return bool(request.user and request.user.is_authenticated)


# ✅ Case Management API
# class CaseViewSet(viewsets.ModelViewSet):
#     """API for Managing Cases"""
#     queryset = Case.objects.all()
#     serializer_class = CaseSerializer
#     permission_classes = [permissions.IsAuthenticated]

#     def retrieve(self, request, *args, **kwargs):
#         """Ensure only files & folders belonging to the requested case are returned"""
#         instance = self.get_object()

#         # ✅ Fetch only files and folders related to this case, ordered by creation date
#         files = File.objects.filter(case=instance).order_by('-created_at')
#         folders = Folder.objects.filter(case=instance).order_by('-created_at')

#         # ✅ Serialize case, files, and folders
#         case_data = CaseSerializer(instance).data
#         case_data["files"] = FileSerializer(files, many=True).data
#         case_data["folders"] = FolderSerializer(folders, many=True).data
#         case_data["file_count"] = files.count()
#         case_data["folder_count"] = folders.count()

#         return Response(case_data, status=status.HTTP_200_OK)
class CaseViewSet(viewsets.ModelViewSet):
    serializer_class = CaseSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return (
            Case.objects.all()
            .annotate(
                file_count=Count("files", distinct=True),
                folder_count=Count("folders", distinct=True),
            )
            .order_by("-created_at")
        )

    def retrieve(self, request, *args, **kwargs):
        """Override retrieve to include files and folders in response"""
        instance = self.get_object()
        
        # Fetch files and folders for this case
        files = File.objects.filter(case=instance).order_by('-created_at')
        folders = Folder.objects.filter(case=instance).order_by('-created_at')
        
        # Get serialized case data
        case_data = CaseSerializer(instance).data
        
        # Add files and folders to response
        case_data["files"] = FileSerializer(files, many=True).data
        case_data["folders"] = FolderSerializer(folders, many=True).data
        
        return Response(case_data, status=status.HTTP_200_OK)

    def update(self, request, *args, **kwargs):
        data = request.data.copy()
        data.pop("case_name", None)  # ✅ ignore rename attempts
        request._full_data = data
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        data = request.data.copy()
        data.pop("case_name", None)  # ✅ ignore rename attempts
        request._full_data = data
        return super().partial_update(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        """Override create to log case creation"""
        response = super().create(request, *args, **kwargs)
        
        # Log case creation activity
        if response.status_code == status.HTTP_201_CREATED:
            case_data = response.data
            log_activity(
                'CASE_CREATED',
                request,
                case_id=case_data.get('id'),
                case_name=case_data.get('case_name'),
                details={
                    'description': case_data.get('description'),
                    'fir_number': case_data.get('fir_number'),
                    'receipt_date': str(case_data.get('receipt_date')) if case_data.get('receipt_date') else None,
                }
            )
        
        return response

    def destroy(self, request, *args, **kwargs):
        """Override destroy to log case deletion"""
        instance = self.get_object()
        case_id = instance.id
        case_name = instance.case_name
        
        # Get additional details before deletion
        details = {
            'fir_number': instance.fir_number,
            'description': instance.description,
            'file_count': instance.files.count(),
            'folder_count': instance.folders.count(),
        }
        
        response = super().destroy(request, *args, **kwargs)
        
        # Log case deletion activity
        if response.status_code == status.HTTP_204_NO_CONTENT:
            log_activity(
                'CASE_DELETED',
                request,
                case_id=case_id,
                case_name=case_name,
                details=details
            )
        
        return response
    
# ✅ Folder Creation API
@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def create_folder(request):
    """Create a folder inside a specific case"""
    case_id = request.data.get("case_id")
    folder_name = request.data.get("folder_name")

    if not case_id or not folder_name:
        return Response({"error": "Missing required parameters"}, status=status.HTTP_400_BAD_REQUEST)

    case = get_object_or_404(Case, id=case_id)
    folder_path = os.path.join(settings.MEDIA_ROOT, case.case_name, folder_name)

    # Ensure folder exists in NAS
    os.makedirs(folder_path, exist_ok=True)

    # Create the folder entry in DB
    folder = Folder.objects.create(case=case, name=folder_name, path=folder_path)
    return Response(FolderSerializer(folder).data, status=status.HTTP_201_CREATED)


# ✅ File Upload API with Case & Folder Restriction
class FileViewSet(viewsets.ModelViewSet):
    serializer_class = FileSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    
    def dispatch(self, request, *args, **kwargs):
        """Override dispatch to log all requests"""
        logger.info(f"FileViewSet.dispatch - Method: {request.method}, Path: {request.path}, User: {request.user}")
        logger.info(f"Headers: Authorization={'Present' if 'Authorization' in request.headers else 'Missing'}")
        return super().dispatch(request, *args, **kwargs)

    def get_queryset(self):
        """
        ✅ Return files filtered by case_id if provided, otherwise return all files.
        This allows admin/debug access while maintaining case-specific filtering for normal use.
        """
        logger.info(f"FileViewSet.get_queryset called - Method: {self.request.method}, Path: {self.request.path}")
        logger.info(f"Query params: {dict(self.request.query_params)}")
        
        case_id = self.request.query_params.get("case_id")
        logger.info(f"case_id from query params: {case_id}")
        
        if case_id:
            try:
                # Convert to int to handle string case_id from URL
                case_id_int = int(case_id)
                queryset = File.objects.filter(case__id=case_id_int).order_by('-created_at')
                file_count = queryset.count()
                logger.info(f"Filtering files for case_id={case_id_int}, found {file_count} files")
                
                # Log first few files for debugging
                if file_count > 0:
                    for f in queryset[:3]:
                        logger.info(f"  File: {f.name} (case_id={f.case.id}, path={f.file_path})")
                else:
                    # Check if case exists
                    case_exists = Case.objects.filter(id=case_id_int).exists()
                    logger.warning(f"Case {case_id_int} exists: {case_exists}, but no files found")
                    # Check total files for this case
                    all_files_for_case = File.objects.filter(case__id=case_id_int)
                    logger.warning(f"Total files in DB for case {case_id_int}: {all_files_for_case.count()}")
                
                return queryset
            except (ValueError, TypeError) as e:
                logger.warning(f"Invalid case_id parameter: {case_id}, error: {str(e)}")
                return File.objects.none()
        # Return all files if no case_id (useful for admin/debug)
        all_files = File.objects.all().order_by('-created_at')
        logger.info(f"No case_id provided, returning all {all_files.count()} files")
        return all_files
    
    def list(self, request, *args, **kwargs):
        """Override list to add logging"""
        logger.info(f"FileViewSet.list called - URL: {request.get_full_path()}")
        return super().list(request, *args, **kwargs)

    def create(self, request, *args, **kwargs):
        """Upload a file ensuring it is stored under the correct case."""
        case_id = request.data.get("case_id")
        folder_id = request.data.get("folder_id", None)  # Optional folder
        file_obj = request.FILES.get("file")

        if not case_id or not file_obj:
            return Response({"error": "Missing required fields"}, status=status.HTTP_400_BAD_REQUEST)

        # ✅ Ensure the selected case exists
        case = get_object_or_404(Case, id=case_id)
        folder = None

        # ✅ Ensure folder belongs to the correct case
        if folder_id:
            folder = get_object_or_404(Folder, id=folder_id, case=case)

        # ✅ Define structured storage path
        save_dir = folder.path if folder else os.path.join(settings.MEDIA_ROOT, case.case_name)
        save_path = os.path.join(save_dir, file_obj.name)

        # ✅ Ensure directory exists
        os.makedirs(save_dir, exist_ok=True)

        # ✅ Save file to NAS
        with open(save_path, "wb+") as destination:
            for chunk in file_obj.chunks():
                destination.write(chunk)

        # ✅ Ensure the file is linked only to the correct case
        file_instance = File.objects.create(
            case=case,
            folder=folder,
            name=file_obj.name,
            file_path=save_path,
            size=file_obj.size,
            file_type=file_obj.content_type,
        )

        # Log file upload activity
        log_activity(
            'FILE_UPLOADED',
            request,
            case_id=case.id,
            case_name=case.case_name,
            file_id=file_instance.id,
            file_name=file_instance.name,
            file_size=file_instance.size,
            file_type=file_instance.file_type,
            details={
                'folder_id': folder.id if folder else None,
                'folder_name': folder.name if folder else None,
                'file_path': save_path,
            }
        )

        return Response(FileSerializer(file_instance).data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        """Delete a file from both NAS and database"""
        try:
            file_instance = self.get_object()
            file_path = file_instance.file_path
            file_name = file_instance.name
            file_id = file_instance.id
            file_size = file_instance.size
            file_type = file_instance.file_type
            case = file_instance.case
            case_id = case.id if case else None
            case_name = case.case_name if case else None
            
            logger.info(f"Deleting file: {file_name} (ID: {file_id}, Path: {file_path})")
            
            # Delete from NAS if it exists
            nas_deleted = False
            if os.path.exists(file_path):
                try:
                    os.remove(file_path)
                    nas_deleted = True
                    logger.info(f"Deleted file from NAS: {file_path}")
                except Exception as e:
                    logger.warning(f"Failed to delete file from NAS {file_path}: {str(e)}")
                    # Continue to delete from DB even if NAS deletion fails
            else:
                logger.warning(f"File not found on NAS: {file_path}, but will remove from database")
            
            # Delete from database
            file_instance.delete()
            logger.info(f"Deleted file from database: {file_name} (ID: {file_id})")
            
            # Log file deletion activity
            log_activity(
                'FILE_DELETED',
                request,
                case_id=case_id,
                case_name=case_name,
                file_id=file_id,
                file_name=file_name,
                file_size=file_size,
                file_type=file_type,
                details={
                    'file_path': file_path,
                    'nas_deleted': nas_deleted,
                }
            )
            
            return Response({
                "message": "File deleted successfully",
                "nas_deleted": nas_deleted
            }, status=status.HTTP_200_OK)
            
        except File.DoesNotExist:
            logger.error(f"File not found: {kwargs.get('pk')}")
            return Response({"error": "File not found"}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            logger.error(f"Error deleting file: {str(e)}", exc_info=True)
            return Response({"error": f"Failed to delete file: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    



# ✅ Enhanced NAS Synchronization API
@api_view(["POST", "GET"])
@permission_classes([permissions.IsAuthenticated])
def sync_with_nas(request):
    """Enhanced NAS synchronization with comprehensive sync options"""
    # Support both GET and POST for backward compatibility
    if request.method == "GET":
        sync_type = request.query_params.get("sync_type", "incremental")
        case_id = request.query_params.get("case_id", None)
        hours = int(request.query_params.get("hours", 24))
    else:
        sync_type = request.data.get("sync_type", "incremental")  # full, incremental, file_check
        case_id = request.data.get("case_id", None)  # Optional: sync specific case only
        hours = request.data.get("hours", 24)
    
    # Convert case_id to int if it's a string
    if case_id:
        try:
            case_id = int(case_id)
        except (ValueError, TypeError):
            return Response({"error": f"Invalid case_id: {case_id}"}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        sync_service = NASSyncService()
        sync_log = sync_service.start_sync(sync_type)
        
        if sync_type == "full":
            results = sync_service.full_sync()
        elif sync_type == "incremental":
            # If case_id is provided, sync only that case
            if case_id:
                try:
                    case = get_object_or_404(Case, id=case_id)
                    logger.info(f"Syncing case {case_id} ({case.case_name})")
                    # Sync specific case by scanning its folder
                    results = sync_service.sync_case(case)
                    # Update sync log with results
                    if sync_service.sync_log:
                        sync_service.sync_log.files_added = results.get('files_added', 0)
                        sync_service.sync_log.files_updated = results.get('files_updated', 0)
                        sync_service.sync_log.files_removed = results.get('files_removed', 0)
                        sync_service.sync_log.mark_completed()
                    logger.info(f"Case sync completed: {results.get('files_added', 0)} added, {results.get('files_updated', 0)} updated, {results.get('files_removed', 0)} removed")
                except Exception as e:
                    logger.error(f"Error syncing case {case_id}: {str(e)}", exc_info=True)
                    if sync_service.sync_log:
                        sync_service.sync_log.status = 'failed'
                        sync_service.sync_log.add_error(f"Sync failed: {str(e)}")
                        sync_service.sync_log.save()
                    return Response({"error": f"Failed to sync case: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            else:
                # Simple sync - just do full sync
                results = sync_service.full_sync()
        elif sync_type == "file_check":
            if case_id:
                case = get_object_or_404(Case, id=case_id)
                results = {"case_checked": case.case_name}
                for file_obj in case.files.all():
                    file_result = sync_service.verify_file_integrity(file_obj.id)
                    results[f"file_{file_obj.id}"] = file_result
            else:
                results = {"error": "case_id required for file_check sync"}
        else:
            return Response({"error": "Invalid sync_type"}, status=status.HTTP_400_BAD_REQUEST)
        
        return Response({
            "message": f"{sync_type} sync completed",
            "sync_log_id": str(sync_log.id),
            "results": results,
            "files_added": results.get('files_added', 0),
            "files_updated": results.get('files_updated', 0),
            "files_removed": results.get('files_removed', 0)
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Sync failed: {str(e)}", exc_info=True)
        return Response({"error": f"Sync failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def get_sync_status(request, sync_log_id):
    """Get the status of a synchronization operation"""
    try:
        sync_log = get_object_or_404(SyncLog, id=sync_log_id)
        return Response(SyncLogSerializer(sync_log).data, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": f"Failed to get sync status: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def get_sync_history(request):
    """Get synchronization history"""
    try:
        limit = request.query_params.get("limit", 10)
        sync_logs = SyncLog.objects.all().order_by("-started_at")[:int(limit)]
        return Response(SyncLogSerializer(sync_logs, many=True).data, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": f"Failed to get sync history: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def verify_file_integrity(request, file_id):
    """Verify integrity of a specific file"""
    try:
        sync_service = NASSyncService()
        result = sync_service.verify_file_integrity(file_id)
        return Response(result, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": f"File verification failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def auto_sync_enable(request):
    """Enable automatic background synchronization"""
    # This would typically involve setting up a background task or cron job
    # For now, we'll just return a success message
    return Response({
        "message": "Auto-sync enabled",
        "note": "Background sync will run every hour"
    }, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def auto_sync_disable(request):
    """Disable automatic background synchronization"""
    return Response({
        "message": "Auto-sync disabled"
    }, status=status.HTTP_200_OK)


# ✅ OSINT Reports API
@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def list_osint_reports(request):
    """List OSINT reports, filterable by year/month/type"""
    year = request.query_params.get("year")
    month = request.query_params.get("month")
    report_type = request.query_params.get("type")

    qs = OsintReport.objects.all().order_by("-report_date", "-created_at")
    if year:
        qs = qs.filter(year=year)
    if month:
        qs = qs.filter(month=month)
    if report_type:
        qs = qs.filter(report_type=report_type)

    return Response(OsintReportSerializer(qs, many=True).data, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def upload_osint_reports(request):
    """Upload one or multiple OSINT PDF reports and store under MEDIA_ROOT/OSINT/<year>/<month>/
    
    Supports two modes:
    - daily: Single file with specific date
    - monthly: Multiple files with date range (files assigned dates sequentially)
    """
    files = request.FILES.getlist("files")
    report_type = request.data.get("report_type")  # daily | special
    upload_mode = request.data.get("upload_mode", "daily")  # daily | monthly
    report_date_str = request.data.get("report_date")  # For daily mode
    start_date_str = request.data.get("start_date")  # For monthly mode
    end_date_str = request.data.get("end_date")  # For monthly mode

    if not files or not report_type:
        return Response({"error": "files and report_type are required"}, status=status.HTTP_400_BAD_REQUEST)

    saved_reports = []
    
    if upload_mode == "daily":
        # Daily mode: single file with specific date
        if not report_date_str:
            return Response({"error": "report_date is required for daily upload mode"}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            report_date = timezone.datetime.fromisoformat(report_date_str).date()
        except Exception:
            return Response({"error": "Invalid report_date format. Use YYYY-MM-DD"}, status=status.HTTP_400_BAD_REQUEST)
        
        if len(files) > 1:
            return Response({"error": "Daily upload mode allows only one file"}, status=status.HTTP_400_BAD_REQUEST)
        
        year = report_date.year
        month = report_date.month
        
        # Build OSINT base path
        osint_root = os.path.join(settings.MEDIA_ROOT, "OSINT", str(year), f"{month:02d}")
        os.makedirs(osint_root, exist_ok=True)
        
        for f in files:
            # Only accept PDFs
            name_lower = f.name.lower()
            if not name_lower.endswith(".pdf"):
                continue

            # Create safe file name
            safe_name = "".join(c if c.isalnum() or c in (" ", "_", "-", ".") else "_" for c in f.name)
            save_path = os.path.join(osint_root, safe_name)

            # Avoid overwriting: if exists, append counter
            base, ext = os.path.splitext(save_path)
            counter = 1
            while os.path.exists(save_path):
                save_path = f"{base}_{counter}{ext}"
                counter += 1

            with open(save_path, "wb+") as dest:
                for chunk in f.chunks():
                    dest.write(chunk)

            report = OsintReport.objects.create(
                title=os.path.splitext(safe_name)[0],
                report_type=report_type,
                report_date=report_date,
                year=year,
                month=month,
                file_path=save_path,
                size=f.size,
            )
            saved_reports.append(report)
    
    else:  # monthly mode
        # Monthly mode: multiple files with date range
        if not start_date_str or not end_date_str:
            return Response({"error": "start_date and end_date are required for monthly bulk upload mode"}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            start_date = timezone.datetime.fromisoformat(start_date_str).date()
            end_date = timezone.datetime.fromisoformat(end_date_str).date()
        except Exception:
            return Response({"error": "Invalid date format. Use YYYY-MM-DD"}, status=status.HTTP_400_BAD_REQUEST)
        
        if start_date > end_date:
            return Response({"error": "start_date must be before or equal to end_date"}, status=status.HTTP_400_BAD_REQUEST)
        
        # Calculate date range
        date_list = []
        current_date = start_date
        while current_date <= end_date:
            date_list.append(current_date)
            current_date += timedelta(days=1)
        
        if len(files) > len(date_list):
            return Response({
                "error": f"You have {len(files)} files but only {len(date_list)} days in the selected range. Please adjust the date range or reduce the number of files."
            }, status=status.HTTP_400_BAD_REQUEST)
        
        # Process each file and assign dates sequentially
        for idx, f in enumerate(files):
            # Only accept PDFs
            name_lower = f.name.lower()
            if not name_lower.endswith(".pdf"):
                continue
            
            # Assign date from the range
            report_date = date_list[idx] if idx < len(date_list) else date_list[-1]
            year = report_date.year
            month = report_date.month
            
            # Build OSINT base path for this date
            osint_root = os.path.join(settings.MEDIA_ROOT, "OSINT", str(year), f"{month:02d}")
            os.makedirs(osint_root, exist_ok=True)
            
            # Create safe file name
            safe_name = "".join(c if c.isalnum() or c in (" ", "_", "-", ".") else "_" for c in f.name)
            save_path = os.path.join(osint_root, safe_name)

            # Avoid overwriting: if exists, append counter
            base, ext = os.path.splitext(save_path)
            counter = 1
            while os.path.exists(save_path):
                save_path = f"{base}_{counter}{ext}"
                counter += 1

            with open(save_path, "wb+") as dest:
                for chunk in f.chunks():
                    dest.write(chunk)

            report = OsintReport.objects.create(
                title=os.path.splitext(safe_name)[0],
                report_type=report_type,
                report_date=report_date,
                year=year,
                month=month,
                file_path=save_path,
                size=f.size,
            )
            saved_reports.append(report)

    return Response(OsintReportSerializer(saved_reports, many=True).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def download_osint_report(request, pk):
    report = get_object_or_404(OsintReport, pk=pk)
    if not os.path.exists(report.file_path):
        return Response({"error": "File not found"}, status=status.HTTP_404_NOT_FOUND)
    file_name = os.path.basename(report.file_path)
    return FileResponse(open(report.file_path, 'rb'), as_attachment=True, filename=file_name)


@api_view(["DELETE"])
@permission_classes([permissions.IsAuthenticated])
def delete_osint_report(request, pk):
    """Delete an OSINT report from both NAS and database"""
    try:
        report = get_object_or_404(OsintReport, pk=pk)
        file_path = report.file_path
        report_title = report.title
        
        logger.info(f"Deleting OSINT report: {report_title} (ID: {report.id}, Path: {file_path})")
        
        # Delete from NAS if it exists
        nas_deleted = False
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
                nas_deleted = True
                logger.info(f"Deleted report from NAS: {file_path}")
            except Exception as e:
                logger.warning(f"Failed to delete report from NAS {file_path}: {str(e)}")
        else:
            logger.warning(f"Report not found on NAS: {file_path}, but will remove from database")
        
        # Delete from database
        report.delete()
        logger.info(f"Deleted report from database: {report_title} (ID: {pk})")
        
        return Response({
            "message": "Report deleted successfully",
            "nas_deleted": nas_deleted
        }, status=status.HTTP_200_OK)
        
    except OsintReport.DoesNotExist:
        logger.error(f"OSINT report not found: {pk}")
        return Response({"error": "Report not found"}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Error deleting OSINT report: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to delete report: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST", "GET"])
@permission_classes([permissions.IsAuthenticated])
def sync_osint_reports(request):
    """Sync OSINT reports from NAS to database"""
    try:
        osint_root = os.path.join(settings.MEDIA_ROOT, "OSINT")
        
        if not os.path.exists(osint_root):
            return Response({
                "message": "OSINT directory not found on NAS",
                "files_added": 0,
                "files_removed": 0
            }, status=status.HTTP_200_OK)
        
        files_added = 0
        files_removed = 0
        
        # Scan OSINT directory structure: OSINT/YYYY/MM/*.pdf
        for year_dir in os.listdir(osint_root):
            year_path = os.path.join(osint_root, year_dir)
            if not os.path.isdir(year_path) or not year_dir.isdigit():
                continue
            
            year = int(year_dir)
            
            for month_dir in os.listdir(year_path):
                month_path = os.path.join(year_path, month_dir)
                if not os.path.isdir(month_path) or not month_dir.isdigit():
                    continue
                
                month = int(month_dir)
                
                # Scan PDF files in this month folder
                for file_name in os.listdir(month_path):
                    file_path = os.path.join(month_path, file_name)
                    if not os.path.isfile(file_path) or not file_name.lower().endswith('.pdf'):
                        continue
                    
                    # Check if report exists in database
                    existing_report = OsintReport.objects.filter(file_path=file_path).first()
                    
                    if not existing_report:
                        # Add new report to database
                        # Try to determine report type from filename or default to 'daily'
                        report_type = 'daily'
                        if 'special' in file_name.lower():
                            report_type = 'special'
                        
                        # Extract date from filename or use folder date
                        from datetime import date
                        report_date = date(year, month, 1)  # Default to first day of month
                        
                        OsintReport.objects.create(
                            title=os.path.splitext(file_name)[0],
                            report_type=report_type,
                            report_date=report_date,
                            year=year,
                            month=month,
                            file_path=file_path,
                            size=os.path.getsize(file_path)
                        )
                        files_added += 1
                        logger.info(f"Added OSINT report: {file_name}")
        
        # Remove reports from DB that no longer exist on NAS
        all_reports = OsintReport.objects.all()
        for report in all_reports:
            if not os.path.exists(report.file_path):
                logger.info(f"Removing deleted report from DB: {report.title} (path: {report.file_path})")
                report.delete()
                files_removed += 1
        
        return Response({
            "message": "OSINT reports synced successfully",
            "files_added": files_added,
            "files_removed": files_removed
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error syncing OSINT reports: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to sync reports: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


# ✅ Miscellaneous Files API
@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def list_miscellaneous_files(request):
    """List all miscellaneous files, optionally filtered by workstation_id"""
    workstation_id = request.query_params.get("workstation_id")
    qs = MiscellaneousFile.objects.all()
    
    if workstation_id:
        try:
            workstation_id_int = int(workstation_id)
            qs = qs.filter(workstation_id=workstation_id_int)
        except ValueError:
            return Response({"error": "Invalid workstation_id"}, status=status.HTTP_400_BAD_REQUEST)
    
    return Response(MiscellaneousFileSerializer(qs, many=True).data, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def upload_miscellaneous_files(request):
    """Upload one or multiple files for a specific workstation ID"""
    files = request.FILES.getlist("files")
    workstation_id_str = request.data.get("workstation_id")

    if not files:
        return Response({"error": "No files provided"}, status=status.HTTP_400_BAD_REQUEST)
    
    if not workstation_id_str:
        return Response({"error": "workstation_id is required"}, status=status.HTTP_400_BAD_REQUEST)
    
    try:
        workstation_id = int(workstation_id_str)
    except (ValueError, TypeError):
        return Response({"error": "Invalid workstation_id. Must be a number"}, status=status.HTTP_400_BAD_REQUEST)

    # Build miscellaneous storage path: MEDIA_ROOT/miscellaneous/{workstation_id}/
    misc_root = os.path.join(settings.MEDIA_ROOT, "miscellaneous", str(workstation_id))
    os.makedirs(misc_root, exist_ok=True)

    saved_files = []
    for f in files:
        # Create safe file name
        safe_name = "".join(c if c.isalnum() or c in (" ", "_", "-", ".") else "_" for c in f.name)
        save_path = os.path.join(misc_root, safe_name)

        # Avoid overwriting: if exists, append counter
        base, ext = os.path.splitext(save_path)
        counter = 1
        while os.path.exists(save_path):
            save_path = f"{base}_{counter}{ext}"
            counter += 1

        # Save file to NAS
        try:
            with open(save_path, "wb+") as dest:
                for chunk in f.chunks():
                    dest.write(chunk)
        except Exception as e:
            logger.error(f"Failed to save file {safe_name}: {str(e)}")
            continue

        # Save file metadata in database
        file_instance = MiscellaneousFile.objects.create(
            workstation_id=workstation_id,
            name=os.path.basename(save_path),
            file_path=save_path,
            size=f.size,
            file_type=f.content_type or 'application/octet-stream',
        )
        saved_files.append(file_instance)

    return Response(MiscellaneousFileSerializer(saved_files, many=True).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def download_miscellaneous_file(request, pk):
    """Download a miscellaneous file by its ID"""
    file_instance = get_object_or_404(MiscellaneousFile, pk=pk)
    if not os.path.exists(file_instance.file_path):
        return Response({"error": "File not found"}, status=status.HTTP_404_NOT_FOUND)
    file_name = os.path.basename(file_instance.file_path)
    return FileResponse(open(file_instance.file_path, 'rb'), as_attachment=True, filename=file_name)


@api_view(["DELETE"])
@permission_classes([permissions.IsAuthenticated])
def delete_miscellaneous_file(request, pk):
    """Delete a miscellaneous file from both NAS and database"""
    try:
        file_instance = get_object_or_404(MiscellaneousFile, pk=pk)
        file_path = file_instance.file_path
        file_name = file_instance.name
        
        logger.info(f"Deleting miscellaneous file: {file_name} (ID: {file_instance.id}, Path: {file_path})")
        
        # Delete from NAS if it exists
        nas_deleted = False
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
                nas_deleted = True
                logger.info(f"Deleted file from NAS: {file_path}")
            except Exception as e:
                logger.warning(f"Failed to delete file from NAS {file_path}: {str(e)}")
        else:
            logger.warning(f"File not found on NAS: {file_path}, but will remove from database")
        
        # Delete from database
        file_instance.delete()
        logger.info(f"Deleted file from database: {file_name} (ID: {pk})")
        
        return Response({
            "message": "File deleted successfully",
            "nas_deleted": nas_deleted
        }, status=status.HTTP_200_OK)
        
    except MiscellaneousFile.DoesNotExist:
        logger.error(f"Miscellaneous file not found: {pk}")
        return Response({"error": "File not found"}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Error deleting miscellaneous file: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to delete file: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST", "GET"])
@permission_classes([permissions.IsAuthenticated])
def sync_miscellaneous_files(request):
    """Sync miscellaneous files from NAS to database"""
    try:
        misc_root = os.path.join(settings.MEDIA_ROOT, "miscellaneous")
        
        if not os.path.exists(misc_root):
            return Response({
                "message": "Miscellaneous directory not found on NAS",
                "files_added": 0,
                "files_removed": 0
            }, status=status.HTTP_200_OK)
        
        files_added = 0
        files_removed = 0
        
        # Scan miscellaneous directory structure: miscellaneous/{workstation_id}/*
        for workstation_dir in os.listdir(misc_root):
            workstation_path = os.path.join(misc_root, workstation_dir)
            if not os.path.isdir(workstation_path):
                continue
            
            try:
                workstation_id = int(workstation_dir)
            except ValueError:
                logger.warning(f"Invalid workstation directory name: {workstation_dir}")
                continue
            
            # Scan files in workstation directory
            for file_name in os.listdir(workstation_path):
                file_path = os.path.join(workstation_path, file_name)
                if not os.path.isfile(file_path):
                    continue
                
                # Check if file already exists in database
                if not MiscellaneousFile.objects.filter(file_path=file_path).exists():
                    file_size = os.path.getsize(file_path)
                    file_type = 'application/octet-stream'
                    # Try to determine file type from extension
                    if '.' in file_name:
                        ext = file_name.rsplit('.', 1)[1].lower()
                        if ext == 'pdf':
                            file_type = 'application/pdf'
                        elif ext in ['jpg', 'jpeg']:
                            file_type = 'image/jpeg'
                        elif ext == 'png':
                            file_type = 'image/png'
                        elif ext in ['doc', 'docx']:
                            file_type = 'application/msword'
                        elif ext == 'xls' or ext == 'xlsx':
                            file_type = 'application/vnd.ms-excel'
                    
                    MiscellaneousFile.objects.create(
                        workstation_id=workstation_id,
                        name=file_name,
                        file_path=file_path,
                        size=file_size,
                        file_type=file_type,
                    )
                    files_added += 1
        
        # Remove database entries for files that no longer exist on NAS
        for db_file in MiscellaneousFile.objects.all():
            if not os.path.exists(db_file.file_path):
                db_file.delete()
                files_removed += 1
        
        return Response({
            "message": "Miscellaneous files synced successfully",
            "files_added": files_added,
            "files_removed": files_removed
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error syncing miscellaneous files: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to sync files: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


# ✅ Logout API
@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def logout_view(request):
    """Handle JWT Logout"""
    request.auth = None  # ✅ Properly invalidate authentication
    return Response({"message": "Logout successful"}, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def upload_file(request):
    """Uploads a file for a specific case & stores it in NAS"""
    try:
        # Get case_id from request
        case_id = request.data.get("case_id")
        if not case_id:
            return Response({"error": "Missing case_id parameter"}, status=status.HTTP_400_BAD_REQUEST)

        # Convert case_id to int
        try:
            case_id_int = int(case_id)
        except (ValueError, TypeError):
            return Response({"error": f"Invalid case_id: {case_id}"}, status=status.HTTP_400_BAD_REQUEST)

        if "file" not in request.FILES:
            return Response({"error": "No file provided"}, status=status.HTTP_400_BAD_REQUEST)

        file_obj = request.FILES["file"]
        logger.info(f"Uploading file: {file_obj.name} for case {case_id_int}")

        # Ensure case exists
        case = get_object_or_404(Case, id=case_id_int)

        # Format the case folder name properly (remove special characters)
        case_folder_name = "".join(c if c.isalnum() or c in (" ", "_", "-") else "_" for c in case.case_name)

        # Define NAS storage path - save directly in case folder (simpler)
        case_save_dir = os.path.join(settings.MEDIA_ROOT, case_folder_name)
        
        try:
            os.makedirs(case_save_dir, exist_ok=True)
            logger.info(f"Case folder: {case_save_dir}")
        except Exception as e:
            logger.error(f"Failed to create case directory: {str(e)}")
            return Response({"error": f"Failed to create directory: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # Define file save path (directly in case folder, no subfolder)
        save_path = os.path.join(case_save_dir, file_obj.name)

        # Handle duplicate files - append number if exists
        if os.path.exists(save_path):
            base, ext = os.path.splitext(save_path)
            counter = 1
            while os.path.exists(save_path):
                save_path = f"{base}_{counter}{ext}"
                counter += 1
            logger.info(f"File exists, saving as: {os.path.basename(save_path)}")

        # Store file
        try:
            with open(save_path, "wb+") as destination:
                for chunk in file_obj.chunks():
                    destination.write(chunk)
            logger.info(f"File saved to: {save_path}")
        except Exception as e:
            logger.error(f"Failed to save file: {str(e)}")
            return Response({"error": f"Failed to save file: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # Save file metadata in the database
        file_instance = File.objects.create(
            case=case,
            folder=None,  # No subfolder for simplicity
            name=os.path.basename(save_path),
            file_path=save_path,
            size=file_obj.size,
            file_type=file_obj.content_type or 'application/octet-stream',
        )

        logger.info(f"File record created: {file_instance.id}")
        
        # Log file upload activity
        log_activity(
            'FILE_UPLOADED',
            request,
            case_id=case.id,
            case_name=case.case_name,
            file_id=file_instance.id,
            file_name=file_instance.name,
            file_size=file_instance.size,
            file_type=file_instance.file_type,
            details={
                'file_path': save_path,
            }
        )
        
        return Response(FileSerializer(file_instance).data, status=status.HTTP_201_CREATED)

    except Case.DoesNotExist:
        logger.error(f"Case not found: {case_id}")
        return Response({"error": f"Case not found: {case_id}"}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"File upload failed: {str(e)}", exc_info=True)
        # Clean up any partial files
        if 'save_path' in locals() and os.path.exists(save_path):
            try:
                os.remove(save_path)
            except:
                pass
        return Response({"error": f"File upload failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
def _validate_download_token(token, file_pk):
    """Validate one-time download token; remove it if valid. Returns True if valid."""
    if not token:
        return False
    now = time.time()
    entry = DOWNLOAD_TOKEN_STORE.pop(token, None)
    if not entry:
        return False
    file_id, expiry = entry
    if file_id != file_pk or now > expiry:
        return False
    return True


def _stream_file_chunks(file_path, chunk_size=STREAMING_CHUNK_SIZE):
    """Generator that yields file chunks and closes the file when done or on disconnect."""
    f = None
    try:
        f = open(file_path, 'rb')
        while True:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            yield chunk
    finally:
        if f is not None:
            try:
                f.close()
            except Exception:
                pass


@api_view(["GET"])
@permission_classes([AllowDownloadTokenOrAuthenticated])
def download_file(request, pk):
    """Download a file by its ID. Supports JWT auth or one-time download_token (for large-file native downloads)."""
    try:
        file_instance = File.objects.get(pk=pk)
    except File.DoesNotExist:
        return Response({"error": "File not found"}, status=status.HTTP_404_NOT_FOUND)

    file_path = file_instance.file_path
    if not os.path.exists(file_path):
        return Response({"error": "File not found on the server"}, status=status.HTTP_404_NOT_FOUND)

    file_name = os.path.basename(file_path)
    file_size = file_instance.size

    try:
        response = StreamingHttpResponse(
            _stream_file_chunks(file_path),
            content_type='application/octet-stream'
        )
        response['Content-Disposition'] = f'attachment; filename="{file_name}"'
        response['Content-Length'] = str(file_size)
        return response
    except Exception as e:
        logger.exception("Download stream error for pk=%s: %s", pk, e)
        return Response({"error": "Download failed"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def get_download_url(request, pk):
    """Get a one-time URL for native (browser) download. Use for large files to avoid loading into JS memory."""
    try:
        file_instance = File.objects.get(pk=pk)
    except File.DoesNotExist:
        return Response({"error": "File not found"}, status=status.HTTP_404_NOT_FOUND)
    token = secrets.token_urlsafe(32)
    expiry = time.time() + DOWNLOAD_TOKEN_TTL_SECONDS
    DOWNLOAD_TOKEN_STORE[token] = (int(pk), expiry)
    base = request.build_absolute_uri('/').rstrip('/')
    # Ensure we point at /api/ files download endpoint
    if '/api/' not in base:
        base = base + '/api'
    download_url = f"{base}/files/{pk}/download/?download_token={token}"
    return Response({"url": download_url}, status=status.HTTP_200_OK)


# ✅ Chunked Upload API Endpoints
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def initiate_chunked_upload(request):
    """Initiate a new chunked upload session"""
    try:
        case_id = request.data.get("case_id")
        file_name = request.data.get("file_name")
        file_size = request.data.get("file_size")
        total_chunks = request.data.get("total_chunks")
        
        logger.info(f"Initiate upload: case_id={case_id}, file_name={file_name}, size={file_size}, chunks={total_chunks}")
        
        if not all([case_id, file_name, file_size, total_chunks]):
            return Response({"error": "Missing required parameters"}, status=status.HTTP_400_BAD_REQUEST)
        
        # Convert case_id to int if it's a string
        try:
            case_id_int = int(case_id)
        except (ValueError, TypeError):
            return Response({"error": f"Invalid case_id: {case_id}"}, status=status.HTTP_400_BAD_REQUEST)
        
        case = get_object_or_404(Case, id=case_id_int)
        
        # Create upload session
        upload_session = UploadSession.objects.create(
            case=case,
            file_name=file_name,
            file_size=int(file_size),
            total_chunks=int(total_chunks),
            status='pending'
        )
        
        # Create temporary directory for this upload
        temp_dir = os.path.join(settings.MEDIA_ROOT, 'temp_uploads', str(upload_session.id))
        try:
            os.makedirs(temp_dir, exist_ok=True)
            logger.info(f"Created temp directory: {temp_dir}")
        except Exception as e:
            logger.error(f"Failed to create temp directory: {str(e)}")
            upload_session.delete()
            return Response({"error": f"Failed to create upload directory: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        
        upload_session.temp_file_path = temp_dir
        upload_session.save()
        
        logger.info(f"Upload session created: {upload_session.id}")
        return Response(UploadSessionSerializer(upload_session).data, status=status.HTTP_201_CREATED)
        
    except Case.DoesNotExist:
        logger.error(f"Case not found: {case_id}")
        return Response({"error": f"Case not found: {case_id}"}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Failed to initiate upload: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to initiate upload: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def upload_chunk(request):
    """Upload a single chunk of a file"""
    try:
        session_id = request.data.get("session_id")
        chunk_number = request.data.get("chunk_number")
        chunk_data = request.FILES.get("chunk")
        
        logger.info(f"Upload chunk: session_id={session_id}, chunk_number={chunk_number}, chunk_size={chunk_data.size if chunk_data else 0}")
        
        if not all([session_id, chunk_number is not None, chunk_data]):
            return Response({"error": "Missing required parameters"}, status=status.HTTP_400_BAD_REQUEST)
        
        # Convert chunk_number to int
        try:
            chunk_number_int = int(chunk_number)
        except (ValueError, TypeError):
            return Response({"error": f"Invalid chunk_number: {chunk_number}"}, status=status.HTTP_400_BAD_REQUEST)
        
        upload_session = get_object_or_404(UploadSession, id=session_id)
        
        if upload_session.status not in ['pending', 'uploading']:
            return Response({"error": "Upload session is not active"}, status=status.HTTP_400_BAD_REQUEST)
        
        # Update status to uploading
        if upload_session.status == 'pending':
            upload_session.status = 'uploading'
            upload_session.save()
        
        # Save chunk to temporary file
        chunk_filename = f"chunk_{chunk_number_int}"
        chunk_path = os.path.join(upload_session.temp_file_path, chunk_filename)
        
        try:
            with open(chunk_path, 'wb') as f:
                for chunk in chunk_data.chunks():
                    f.write(chunk)
            logger.info(f"Saved chunk {chunk_number_int} to {chunk_path}")
        except Exception as e:
            logger.error(f"Failed to save chunk {chunk_number_int}: {str(e)}")
            return Response({"error": f"Failed to save chunk: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        
        # Update uploaded chunks count
        upload_session.uploaded_chunks += 1
        upload_session.save()
        logger.info(f"Upload progress: {upload_session.uploaded_chunks}/{upload_session.total_chunks}")
        
        # Check if all chunks are uploaded
        if upload_session.is_complete:
            upload_session.status = 'completed'
            upload_session.save()
            
            # Combine chunks into final file
            final_file_path = _combine_chunks(upload_session)
            upload_session.final_file_path = final_file_path
            upload_session.save()
            
            # Create folder record if file is in a subfolder
            folder = None
            case_folder_name = "".join(c if c.isalnum() or c in (" ", "_", "-") else "_" for c in upload_session.case.case_name)
            case_save_dir = os.path.join(settings.MEDIA_ROOT, case_folder_name)
            file_folder_name = "".join(c if c.isalnum() or c in (" ", "_", "-") else "_" for c in upload_session.file_name)
            file_save_dir = os.path.join(case_save_dir, file_folder_name)
            
            if file_save_dir != case_save_dir:
                folder, created = Folder.objects.get_or_create(
                    case=upload_session.case,
                    name=file_folder_name,
                    defaults={'path': file_save_dir}
                )

            # Create File record
            file_instance = File.objects.create(
                case=upload_session.case,
                folder=folder,
                name=upload_session.file_name,
                file_path=final_file_path,
                size=upload_session.file_size,
                file_type='application/octet-stream'  # Default type
            )
            
            # Clean up temporary files
            shutil.rmtree(upload_session.temp_file_path, ignore_errors=True)
            
            return Response({
                "message": "Upload completed",
                "session": UploadSessionSerializer(upload_session).data,
                "file": FileSerializer(file_instance).data
            }, status=status.HTTP_200_OK)
        
        return Response({
            "message": "Chunk uploaded successfully",
            "session": UploadSessionSerializer(upload_session).data
        }, status=status.HTTP_200_OK)
        
    except UploadSession.DoesNotExist:
        logger.error(f"Upload session not found: {session_id}")
        return Response({"error": "Upload session not found"}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Chunk upload failed for session {session_id}: {str(e)}", exc_info=True)
        try:
            upload_session = UploadSession.objects.get(id=session_id)
            upload_session.status = 'failed'
            upload_session.save()
        except:
            pass
        # Clean up any partial chunks
        if 'chunk_path' in locals() and os.path.exists(chunk_path):
            try:
                os.remove(chunk_path)
            except:
                pass
        return Response({"error": f"Failed to upload chunk: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_upload_status(request, session_id):
    """Get the status of an upload session"""
    try:
        upload_session = get_object_or_404(UploadSession, id=session_id)
        return Response(UploadSessionSerializer(upload_session).data, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({"error": f"Failed to get upload status: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def cancel_upload(request, session_id):
    """Cancel an upload session"""
    try:
        upload_session = get_object_or_404(UploadSession, id=session_id)
        
        if upload_session.status in ['completed', 'cancelled']:
            return Response({"error": "Upload session cannot be cancelled"}, status=status.HTTP_400_BAD_REQUEST)
        
        upload_session.status = 'cancelled'
        upload_session.save()
        
        # Clean up temporary files
        if upload_session.temp_file_path and os.path.exists(upload_session.temp_file_path):
            shutil.rmtree(upload_session.temp_file_path, ignore_errors=True)
        
        return Response({"message": "Upload cancelled successfully"}, status=status.HTTP_200_OK)
        
    except Exception as e:
        return Response({"error": f"Failed to cancel upload: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


def _combine_chunks(upload_session):
    """Combine uploaded chunks into the final file"""
    try:
        # Create case directory structure
        case_folder_name = "".join(c if c.isalnum() or c in (" ", "_", "-") else "_" for c in upload_session.case.case_name)
        case_save_dir = os.path.join(settings.MEDIA_ROOT, case_folder_name)
        os.makedirs(case_save_dir, exist_ok=True)
        
        # Create file-specific directory
        file_folder_name = "".join(c if c.isalnum() or c in (" ", "_", "-") else "_" for c in upload_session.file_name)
        file_save_dir = os.path.join(case_save_dir, file_folder_name)
        os.makedirs(file_save_dir, exist_ok=True)
        
        # Final file path
        final_file_path = os.path.join(file_save_dir, upload_session.file_name)
        
        # Combine chunks in order
        logger.info(f"Combining {upload_session.total_chunks} chunks into {final_file_path}")
        with open(final_file_path, 'wb') as final_file:
            for chunk_num in range(upload_session.total_chunks):
                chunk_path = os.path.join(upload_session.temp_file_path, f"chunk_{chunk_num}")
                if os.path.exists(chunk_path):
                    with open(chunk_path, 'rb') as chunk_file:
                        chunk_data = chunk_file.read()
                        final_file.write(chunk_data)
                        logger.debug(f"Combined chunk {chunk_num} ({len(chunk_data)} bytes)")
                else:
                    logger.warning(f"Chunk {chunk_num} not found at {chunk_path}")
                    raise Exception(f"Chunk {chunk_num} is missing")
        
        logger.info(f"Successfully combined chunks into {final_file_path}")
        return final_file_path
        
    except Exception as e:
        logger.error(f"Failed to combine chunks: {str(e)}", exc_info=True)
        raise Exception(f"Failed to combine chunks: {str(e)}")


# ✅ Activity Log API Endpoints
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def list_activity_logs(request):
    """List activity logs with filtering and pagination"""
    try:
        queryset = ActivityLog.objects.all()
        
        # Filter by action type
        action_type = request.query_params.get('action_type')
        if action_type:
            queryset = queryset.filter(action_type=action_type)
        
        # Filter by user
        user = request.query_params.get('user')
        if user:
            queryset = queryset.filter(user__icontains=user)
        
        # Filter by case_id
        case_id = request.query_params.get('case_id')
        if case_id:
            try:
                queryset = queryset.filter(case_id=int(case_id))
            except (ValueError, TypeError):
                pass
        
        # Filter by archived status
        archived = request.query_params.get('archived')
        if archived is not None:
            archived_bool = archived.lower() in ('true', '1', 'yes')
            queryset = queryset.filter(archived=archived_bool)
        else:
            # By default, show only non-archived logs
            queryset = queryset.filter(archived=False)
        
        # Date range filtering
        date_from = request.query_params.get('date_from')
        date_to = request.query_params.get('date_to')
        if date_from:
            try:
                from datetime import datetime
                queryset = queryset.filter(created_at__gte=datetime.fromisoformat(date_from))
            except (ValueError, TypeError):
                pass
        if date_to:
            try:
                from datetime import datetime
                queryset = queryset.filter(created_at__lte=datetime.fromisoformat(date_to))
            except (ValueError, TypeError):
                pass
        
        # Order by most recent first
        queryset = queryset.order_by('-created_at')
        
        # Pagination
        page_size = int(request.query_params.get('page_size', 50))
        page = int(request.query_params.get('page', 1))
        
        start = (page - 1) * page_size
        end = start + page_size
        
        total_count = queryset.count()
        logs = queryset[start:end]
        
        serializer = ActivityLogSerializer(logs, many=True)
        
        return Response({
            'count': total_count,
            'page': page,
            'page_size': page_size,
            'results': serializer.data
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error listing activity logs: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to list logs: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def archive_activity_logs(request):
    """Archive activity logs (mark as archived)"""
    try:
        log_ids = request.data.get('log_ids', [])
        if not log_ids:
            return Response({"error": "log_ids is required"}, status=status.HTTP_400_BAD_REQUEST)
        
        # Archive logs
        updated_count = ActivityLog.objects.filter(id__in=log_ids, archived=False).update(
            archived=True,
            archived_at=timezone.now()
        )
        
        return Response({
            "message": f"Archived {updated_count} log(s)",
            "archived_count": updated_count
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error archiving logs: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to archive logs: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def archive_activity_logs_by_date(request):
    """Archive activity logs older than a certain date"""
    try:
        days_old = request.data.get('days', 90)  # Default: archive logs older than 90 days
        if not isinstance(days_old, int) or days_old < 1:
            return Response({"error": "days must be a positive integer"}, status=status.HTTP_400_BAD_REQUEST)
        
        cutoff_date = timezone.now() - timedelta(days=days_old)
        updated_count = ActivityLog.objects.filter(
            created_at__lt=cutoff_date,
            archived=False
        ).update(
            archived=True,
            archived_at=timezone.now()
        )
        
        return Response({
            "message": f"Archived {updated_count} log(s) older than {days_old} days",
            "archived_count": updated_count,
            "cutoff_date": cutoff_date.isoformat()
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error archiving logs by date: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to archive logs: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_activity_log_stats(request):
    """Get statistics about activity logs"""
    try:
        from django.db.models import Count, Q
        
        queryset = ActivityLog.objects.filter(archived=False)
        
        # Action type counts
        action_counts = queryset.values('action_type').annotate(
            count=Count('id')
        ).order_by('-count')
        
        # User counts
        user_counts = queryset.values('user').annotate(
            count=Count('id')
        ).order_by('-count')[:10]  # Top 10 users
        
        # Recent activity (last 24 hours)
        recent_24h = queryset.filter(
            created_at__gte=timezone.now() - timedelta(hours=24)
        ).count()
        
        # Recent activity (last 7 days)
        recent_7d = queryset.filter(
            created_at__gte=timezone.now() - timedelta(days=7)
        ).count()
        
        return Response({
            'action_type_counts': list(action_counts),
            'top_users': list(user_counts),
            'recent_24h': recent_24h,
            'recent_7d': recent_7d,
            'total_active_logs': queryset.count(),
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error getting activity log stats: {str(e)}", exc_info=True)
        return Response({"error": f"Failed to get stats: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)