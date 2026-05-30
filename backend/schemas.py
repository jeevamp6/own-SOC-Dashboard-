from pydantic import BaseModel, EmailStr
from typing import List, Optional
import datetime

# --- Auth ---
class UserSignup(BaseModel):
    name: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    email: Optional[str] = None

class UserResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str
    status: str
    last_active: str
    avatar: str

    class Config:
        from_attributes = True

class UserProfileUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    avatar: Optional[str] = None

class UserInvite(BaseModel):
    email: EmailStr
    role: str

# --- Settings ---
class SettingsResponse(BaseModel):
    org_name: str
    api_key: str
    webhook_url: str
    alert_threshold: str
    email_notifs: bool
    slack_notifs: bool
    auto_block: bool
    retention_days: int
    mfa_required: bool
    sso_enabled: bool

    class Config:
        from_attributes = True

class SettingsUpdate(BaseModel):
    org_name: Optional[str] = None
    webhook_url: Optional[str] = None
    alert_threshold: Optional[str] = None
    email_notifs: Optional[bool] = None
    slack_notifs: Optional[bool] = None
    auto_block: Optional[bool] = None
    retention_days: Optional[int] = None
    mfa_required: Optional[bool] = None
    sso_enabled: Optional[bool] = None

# --- Alerts ---
class AlertResponse(BaseModel):
    id: str
    type: str
    severity: str
    source: str
    target: str
    country: str
    mitre: str
    time: datetime.datetime
    status: str
    count: int

    class Config:
        from_attributes = True

class AlertUpdateStatus(BaseModel):
    status: str

# --- Incidents ---
class IncidentCreate(BaseModel):
    title: str
    severity: str
    assignee: Optional[str] = "Unassigned"
    score: Optional[int] = 50

class IncidentUpdate(BaseModel):
    status: Optional[str] = None
    assignee: Optional[str] = None
    severity: Optional[str] = None
    score: Optional[int] = None

class IncidentResponse(BaseModel):
    id: str
    title: str
    severity: str
    status: str
    assignee: str
    created: datetime.datetime
    updated: datetime.datetime
    alerts: int
    score: int

    class Config:
        from_attributes = True

# --- Audit Logs ---
class AuditLogResponse(BaseModel):
    log_id: str
    user: str
    action: str
    resource: str
    ip: str
    result: str
    time: datetime.datetime

    class Config:
        from_attributes = True

# --- Copilot & Analyzer ---
class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: List[ChatMessage]

class ChatResponse(BaseModel):
    content: str

class AnalyzerResponse(BaseModel):
    riskScore: int
    riskLevel: str
    threatCategory: str
    indicators: List[str]
    artifacts: List[str]
    recommendations: List[str]
    summary: str
