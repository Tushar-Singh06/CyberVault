from django.db import models
from django.utils import timezone
import os
import uuid

class Case(models.Model):
    """Represents an investigation case"""
    case_name = models.CharField(max_length=255)
    description = models.TextField(blank=True, null=True)
    receipt_date = models.DateField(blank=True, null=True)
    fir_number = models.CharField(max_length=100, unique=True, blank=True, null=True)
    fir_date = models.DateField(blank=True, null=True)
    police_station = models.CharField(max_length=255, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.case_name

class Folder(models.Model):
    """Represents a folder inside a case"""
    case = models.ForeignKey(Case, on_delete=models.CASCADE, related_name="folders")
    name = models.CharField(max_length=255)
    path = models.CharField(max_length=500, unique=True)  # Full NAS path
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.case.case_name} - {self.name}"

class File(models.Model):
    """Represents a file inside a folder or case root"""
    case = models.ForeignKey(Case, on_delete=models.CASCADE, related_name="files")
    folder = models.ForeignKey(Folder, on_delete=models.CASCADE, null=True, blank=True, related_name="files")

    name = models.CharField(max_length=255)
    file_path = models.CharField(max_length=500, unique=True)  # Full NAS path
    size = models.BigIntegerField()
    file_type = models.CharField(max_length=50)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.case.case_name} - {self.name}"

class UploadSession(models.Model):
    """Tracks chunked file upload sessions"""
    UPLOAD_STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('uploading', 'Uploading'),
        ('completed', 'Completed'),
        ('failed', 'Failed'),
        ('cancelled', 'Cancelled'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    case = models.ForeignKey(Case, on_delete=models.CASCADE, related_name="upload_sessions")
    file_name = models.CharField(max_length=255)
    file_size = models.BigIntegerField()
    total_chunks = models.IntegerField()
    uploaded_chunks = models.IntegerField(default=0)
    status = models.CharField(max_length=20, choices=UPLOAD_STATUS_CHOICES, default='pending')
    temp_file_path = models.CharField(max_length=500, blank=True, null=True)
    final_file_path = models.CharField(max_length=500, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return f"{self.case.case_name} - {self.file_name} ({self.status})"
    
    @property
    def progress_percentage(self):
        if self.total_chunks == 0:
            return 0
        return round((self.uploaded_chunks / self.total_chunks) * 100, 2)
    
    @property
    def is_complete(self):
        return self.uploaded_chunks >= self.total_chunks

class SyncLog(models.Model):
    """Tracks synchronization operations between database and NAS"""
    SYNC_TYPE_CHOICES = [
        ('full', 'Full Sync'),
        ('incremental', 'Incremental Sync'),
        ('file_check', 'File Check'),
        ('folder_check', 'Folder Check'),
        ('cleanup', 'Cleanup'),
    ]
    
    SYNC_STATUS_CHOICES = [
        ('started', 'Started'),
        ('in_progress', 'In Progress'),
        ('completed', 'Completed'),
        ('failed', 'Failed'),
        ('partial', 'Partial'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sync_type = models.CharField(max_length=20, choices=SYNC_TYPE_CHOICES)
    status = models.CharField(max_length=20, choices=SYNC_STATUS_CHOICES, default='started')
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    
    # Statistics
    files_checked = models.IntegerField(default=0)
    files_added = models.IntegerField(default=0)
    files_removed = models.IntegerField(default=0)
    files_updated = models.IntegerField(default=0)
    folders_checked = models.IntegerField(default=0)
    folders_added = models.IntegerField(default=0)
    folders_removed = models.IntegerField(default=0)
    
    # Error tracking
    errors = models.JSONField(default=list, blank=True)
    warnings = models.JSONField(default=list, blank=True)
    
    # Performance metrics
    duration_seconds = models.FloatField(null=True, blank=True)
    
    def __str__(self):
        return f"{self.sync_type} - {self.status} ({self.started_at})"
    
    @property
    def is_running(self):
        return self.status in ['started', 'in_progress']
    
    def mark_completed(self):
        self.status = 'completed'
        self.completed_at = timezone.now()
        if self.started_at:
            self.duration_seconds = (self.completed_at - self.started_at).total_seconds()
        self.save()
    
    def add_error(self, error_message, file_path=None):
        error_entry = {
            'message': error_message,
            'file_path': file_path,
            'timestamp': timezone.now().isoformat()
        }
        self.errors.append(error_entry)
        self.save()
    
    def add_warning(self, warning_message, file_path=None):
        warning_entry = {
            'message': warning_message,
            'file_path': file_path,
            'timestamp': timezone.now().isoformat()
        }
        self.warnings.append(warning_entry)
        self.save()


class OsintReport(models.Model):
    """Stores OSINT team reports, saved into monthly folders by year"""
    REPORT_TYPE_CHOICES = [
        ("daily", "Daily"),
        ("special", "Special"),
    ]

    title = models.CharField(max_length=255)
    report_type = models.CharField(max_length=20, choices=REPORT_TYPE_CHOICES)
    report_date = models.DateField()
    year = models.IntegerField()
    month = models.IntegerField()  # 1-12
    file_path = models.CharField(max_length=600, unique=True)
    size = models.BigIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.report_type.title()} Report - {self.title} ({self.report_date})"

    class Meta:
        ordering = ("-report_date", "-created_at")


class MiscellaneousFile(models.Model):
    """Stores miscellaneous files organized by workstation ID"""
    workstation_id = models.IntegerField()
    name = models.CharField(max_length=255)
    file_path = models.CharField(max_length=600, unique=True)
    size = models.BigIntegerField()
    file_type = models.CharField(max_length=100, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Workstation {self.workstation_id} - {self.name}"

    class Meta:
        ordering = ("-created_at",)


class ActivityLog(models.Model):
    """Tracks admin activities like case creation, deletion, and file uploads"""
    ACTION_CHOICES = [
        ('CASE_CREATED', 'Case Created'),
        ('CASE_DELETED', 'Case Deleted'),
        ('FILE_UPLOADED', 'File Uploaded'),
        ('FILE_DELETED', 'File Deleted'),
    ]
    
    action_type = models.CharField(max_length=20, choices=ACTION_CHOICES)
    user = models.CharField(max_length=255)  # Username
    user_id = models.IntegerField(null=True, blank=True)  # User ID if available
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    
    # Related entity information
    case_id = models.IntegerField(null=True, blank=True)
    case_name = models.CharField(max_length=255, blank=True, null=True)
    file_id = models.IntegerField(null=True, blank=True)
    file_name = models.CharField(max_length=255, blank=True, null=True)
    file_size = models.BigIntegerField(null=True, blank=True)
    file_type = models.CharField(max_length=100, blank=True, null=True)
    
    # Additional details stored as JSON
    details = models.JSONField(default=dict, blank=True)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    archived = models.BooleanField(default=False)
    archived_at = models.DateTimeField(null=True, blank=True)
    
    def __str__(self):
        return f"{self.action_type} by {self.user} at {self.created_at}"
    
    class Meta:
        ordering = ("-created_at",)
        indexes = [
            models.Index(fields=['-created_at']),
            models.Index(fields=['action_type']),
            models.Index(fields=['user']),
            models.Index(fields=['archived']),
        ]

