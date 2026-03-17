from rest_framework import serializers
from .models import Case, File, Folder, UploadSession, SyncLog, OsintReport, MiscellaneousFile, ActivityLog
from django.db.models import Count

# class CaseSerializer(serializers.ModelSerializer):
#     class Meta:
#         model = Case
#         fields = "__all__"
class CaseSerializer(serializers.ModelSerializer):
    file_count = serializers.IntegerField(read_only=True)
    folder_count = serializers.IntegerField(read_only=True)
    has_files = serializers.SerializerMethodField()

    class Meta:
        model = Case
        fields = "__all__"
        # read_only_fields = ("case_name",)   # ✅ block renaming

    def get_has_files(self, obj):
        fc = getattr(obj, "file_count", None)
        if fc is not None:
            return fc > 0
        return File.objects.filter(case=obj).exists()
class FolderSerializer(serializers.ModelSerializer):
    class Meta:
        model = Folder
        fields = "__all__"

class FileSerializer(serializers.ModelSerializer):
    class Meta:
        model = File
        fields = "__all__"

class UploadSessionSerializer(serializers.ModelSerializer):
    progress_percentage = serializers.ReadOnlyField()
    is_complete = serializers.ReadOnlyField()
    
    class Meta:
        model = UploadSession
        fields = "__all__"

class SyncLogSerializer(serializers.ModelSerializer):
    is_running = serializers.ReadOnlyField()
    
    class Meta:
        model = SyncLog
        fields = "__all__"


class OsintReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = OsintReport
        fields = "__all__"


class MiscellaneousFileSerializer(serializers.ModelSerializer):
    class Meta:
        model = MiscellaneousFile
        fields = "__all__"


class ActivityLogSerializer(serializers.ModelSerializer):
    action_type_display = serializers.CharField(source='get_action_type_display', read_only=True)
    
    class Meta:
        model = ActivityLog
        fields = "__all__"
