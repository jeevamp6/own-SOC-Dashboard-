from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from backend.database import Base
import datetime

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="SOC Analyst") # Admin, SOC Analyst, Viewer
    status = Column(String, default="Active") # Active, Inactive
    last_active = Column(String, default="Just now")
    avatar = Column(String, default="US") # 2-letter initials

    # Relationships
    settings = relationship("UserSettings", back_populates="user", uselist=False, cascade="all, delete-orphan")

class UserSettings(Base):
    __tablename__ = "user_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    org_name = Column(String, default="Acme Corp")
    api_key = Column(String, default="sk-soc-6a7f8e9d0c2b")
    webhook_url = Column(String, default="https://hooks.acme.com/soc")
    alert_threshold = Column(String, default="High")
    email_notifs = Column(Boolean, default=True)
    slack_notifs = Column(Boolean, default=False)
    auto_block = Column(Boolean, default=True)
    retention_days = Column(Integer, default=90)
    mfa_required = Column(Boolean, default=True)
    sso_enabled = Column(Boolean, default=False)

    # Relationships
    user = relationship("User", back_populates="settings")

class Alert(Base):
    __tablename__ = "alerts"

    id = Column(String, primary_key=True, index=True) # ALT-XXXXX
    type = Column(String, nullable=False)
    severity = Column(String, nullable=False) # Critical, High, Medium, Low
    source = Column(String, nullable=False)
    target = Column(String, nullable=False)
    country = Column(String, nullable=False)
    mitre = Column(String, nullable=False)
    time = Column(DateTime, default=datetime.datetime.utcnow)
    status = Column(String, default="New") # New, In Progress, Resolved, Escalated
    count = Column(Integer, default=1)

class Incident(Base):
    __tablename__ = "incidents"

    id = Column(String, primary_key=True, index=True) # INC-XXXX
    title = Column(String, nullable=False)
    severity = Column(String, nullable=False) # Critical, High, Medium, Low
    status = Column(String, default="Open") # Open, Investigating, Contained, Resolved
    assignee = Column(String, default="Unassigned")
    created = Column(DateTime, default=datetime.datetime.utcnow)
    updated = Column(DateTime, default=datetime.datetime.utcnow)
    alerts = Column(Integer, default=1)
    score = Column(Integer, default=50)

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    log_id = Column(String, unique=True, index=True) # LOG-XXXXX
    user = Column(String, nullable=False)
    action = Column(String, nullable=False) # LOGIN, ALERT_RESOLVED, etc.
    resource = Column(String, nullable=False)
    ip = Column(String, nullable=False)
    result = Column(String, nullable=False) # Success, Failed
    time = Column(DateTime, default=datetime.datetime.utcnow)
