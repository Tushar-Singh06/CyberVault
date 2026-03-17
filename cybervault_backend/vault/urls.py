from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .views import (
    FileViewSet, CaseViewSet, create_folder, sync_with_nas, logout_view, 
    upload_file, download_file, get_download_url, initiate_chunked_upload, upload_chunk, 
    get_upload_status, cancel_upload, get_sync_status, get_sync_history,
    verify_file_integrity, auto_sync_enable, auto_sync_disable,
    list_osint_reports, upload_osint_reports, download_osint_report, delete_osint_report, sync_osint_reports,
    list_miscellaneous_files, upload_miscellaneous_files, download_miscellaneous_file, delete_miscellaneous_file, sync_miscellaneous_files,
    list_activity_logs, archive_activity_logs, archive_activity_logs_by_date, get_activity_log_stats
)
from .views import CaseViewSet
# Create the router instance
router = DefaultRouter()

# Register FileViewSet and CaseViewSet with a custom basename
router.register(r'files', FileViewSet, basename="files")
router.register(r'cases', CaseViewSet, basename="cases")

# Define the URL patterns
urlpatterns = [
    # Auth routes
    path("auth/login/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("auth/logout/", logout_view, name="logout"),
    
    # Custom case-related actions
    path("cases/folder/create/", create_folder, name="create_folder"),
    path("cases/sync/", sync_with_nas, name="sync_with_nas"),
    
    # Enhanced sync endpoints
    path("sync/status/<uuid:sync_log_id>/", get_sync_status, name="get_sync_status"),
    path("sync/history/", get_sync_history, name="get_sync_history"),
    path("sync/auto/enable/", auto_sync_enable, name="auto_sync_enable"),
    path("sync/auto/disable/", auto_sync_disable, name="auto_sync_disable"),
    path("files/<int:file_id>/verify/", verify_file_integrity, name="verify_file_integrity"),
    
    # OSINT reports
    path("osint/reports/", list_osint_reports, name="list_osint_reports"),
    path("osint/reports/upload/", upload_osint_reports, name="upload_osint_reports"),
    path("osint/reports/sync/", sync_osint_reports, name="sync_osint_reports"),
    path("osint/reports/<int:pk>/download/", download_osint_report, name="download_osint_report"),
    path("osint/reports/<int:pk>/delete/", delete_osint_report, name="delete_osint_report"),
    
    # Miscellaneous files
    path("miscellaneous/files/", list_miscellaneous_files, name="list_miscellaneous_files"),
    path("miscellaneous/files/upload/", upload_miscellaneous_files, name="upload_miscellaneous_files"),
    path("miscellaneous/files/sync/", sync_miscellaneous_files, name="sync_miscellaneous_files"),
    path("miscellaneous/files/<int:pk>/download/", download_miscellaneous_file, name="download_miscellaneous_file"),
    path("miscellaneous/files/<int:pk>/delete/", delete_miscellaneous_file, name="delete_miscellaneous_file"),
    
    # File upload
    path("files/upload/", upload_file, name="upload_file"),
    
    # Custom file download action (moved to a separate view)
    path("files/<int:pk>/download/", download_file, name="download_file"),
    path("files/<int:pk>/download-url/", get_download_url, name="get_download_url"),
    
    # Chunked upload endpoints
    path("upload/initiate/", initiate_chunked_upload, name="initiate_chunked_upload"),
    path("upload/chunk/", upload_chunk, name="upload_chunk"),
    path("upload/status/<uuid:session_id>/", get_upload_status, name="get_upload_status"),
    path("upload/cancel/<uuid:session_id>/", cancel_upload, name="cancel_upload"),
    
    # Activity Log endpoints
    path("activity-logs/", list_activity_logs, name="list_activity_logs"),
    path("activity-logs/archive/", archive_activity_logs, name="archive_activity_logs"),
    path("activity-logs/archive-by-date/", archive_activity_logs_by_date, name="archive_activity_logs_by_date"),
    path("activity-logs/stats/", get_activity_log_stats, name="get_activity_log_stats"),
    
] + router.urls  # Append the router URLs for viewsets
