from django.contrib import admin
from .models import Case, Folder, File, UploadSession, SyncLog, OsintReport, ActivityLog

@admin.register(Case)
class CaseAdmin(admin.ModelAdmin):
    list_display = ("id", "case_name", "fir_number", "receipt_date","police_station",  "created_at")
    search_fields = ("case_name", "fir_number", "police_station")
    list_filter = ("receipt_date", "created_at")
    ordering = ("-created_at",)

@admin.register(Folder)
class FolderAdmin(admin.ModelAdmin):
    list_display = ("id", "case", "name", "path", "created_at")
    search_fields = ("name", "path", "case__case_name")
    list_filter = ("created_at",)

@admin.register(File)
class FileAdmin(admin.ModelAdmin):
    list_display = ("id", "case", "folder", "name", "file_type", "size", "created_at")
    search_fields = ("name", "file_path", "file_type", "case__case_name")
    list_filter = ("created_at", "file_type")

@admin.register(UploadSession)
class UploadSessionAdmin(admin.ModelAdmin):
    list_display = ("id", "case", "file_name", "file_size", "status", "progress_percentage", "created_at")
    search_fields = ("file_name", "case__case_name")
    list_filter = ("status", "created_at")
    readonly_fields = ("progress_percentage", "is_complete")

@admin.register(SyncLog)
class SyncLogAdmin(admin.ModelAdmin):
    list_display = ("id", "sync_type", "status", "started_at", "completed_at", "duration_seconds", "files_added", "files_removed")
    search_fields = ("sync_type", "status")
    list_filter = ("sync_type", "status", "started_at")
    readonly_fields = ("is_running", "duration_seconds")
    fieldsets = (
        ("Sync Information", {
            "fields": ("sync_type", "status", "started_at", "completed_at", "duration_seconds", "is_running")
        }),
        ("Statistics", {
            "fields": ("files_checked", "files_added", "files_removed", "files_updated", "folders_checked", "folders_added", "folders_removed")
        }),
        ("Logs", {
            "fields": ("errors", "warnings"),
            "classes": ("collapse",)
        })
    )

@admin.register(OsintReport)
class OsintReportAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "report_type", "report_date", "year", "month", "size", "created_at")
    search_fields = ("title", "report_type", "file_path")
    list_filter = ("report_type", "year", "month", "report_date", "created_at")

@admin.register(ActivityLog)
class ActivityLogAdmin(admin.ModelAdmin):
    list_display = ("id", "action_type", "user", "ip_address", "case_name", "file_name", "created_at", "archived")
    search_fields = ("user", "case_name", "file_name", "ip_address", "action_type")
    list_filter = ("action_type", "archived", "created_at", "user")
    readonly_fields = ("created_at", "archived_at")
    ordering = ("-created_at",)
    
    fieldsets = (
        ("Activity Information", {
            "fields": ("action_type", "created_at", "archived", "archived_at")
        }),
        ("User Information", {
            "fields": ("user", "user_id", "ip_address")
        }),
        ("Related Entities", {
            "fields": ("case_id", "case_name", "file_id", "file_name", "file_size", "file_type"),
            "classes": ("collapse",)
        }),
        ("Details", {
            "fields": ("details",),
            "classes": ("collapse",)
        })
    )
