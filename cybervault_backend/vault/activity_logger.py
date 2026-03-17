"""
Utility functions for logging admin activities
"""
from .models import ActivityLog
from django.utils import timezone
import json


def get_client_ip(request):
    """
    Get the client IP address from request.
    Handles proxies and load balancers.
    """
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0]
    else:
        ip = request.META.get('REMOTE_ADDR')
    return ip


def log_activity(action_type, request, **kwargs):
    """
    Log an activity to the ActivityLog model.
    
    Args:
        action_type: One of the ACTION_CHOICES (e.g., 'CASE_CREATED')
        request: Django request object
        **kwargs: Additional details to store:
            - case_id: ID of the case
            - case_name: Name of the case
            - file_id: ID of the file
            - file_name: Name of the file
            - file_size: Size of the file
            - file_type: Type of the file
            - details: Additional JSON-serializable data
    """
    try:
        # Get user information
        user = request.user if hasattr(request, 'user') and request.user.is_authenticated else None
        username = user.username if user else 'Anonymous'
        user_id = user.id if user else None
        
        # Get IP address
        ip_address = get_client_ip(request)
        
        # Extract kwargs
        case_id = kwargs.get('case_id')
        case_name = kwargs.get('case_name')
        file_id = kwargs.get('file_id')
        file_name = kwargs.get('file_name')
        file_size = kwargs.get('file_size')
        file_type = kwargs.get('file_type')
        details = kwargs.get('details', {})
        
        # Create activity log entry
        ActivityLog.objects.create(
            action_type=action_type,
            user=username,
            user_id=user_id,
            ip_address=ip_address,
            case_id=case_id,
            case_name=case_name,
            file_id=file_id,
            file_name=file_name,
            file_size=file_size,
            file_type=file_type,
            details=details,
        )
    except Exception as e:
        # Log error but don't break the main operation
        import logging
        logger = logging.getLogger(__name__)
        logger.error(f"Failed to log activity: {str(e)}", exc_info=True)
