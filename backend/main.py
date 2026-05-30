import os
import random
import datetime
import json
import httpx
from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List

from backend.config import settings
from backend.database import get_db, engine
from backend import models, schemas, auth

# ── Shared constants ─────────────────────────────────────────────────────────
SEVERITIES = ["Critical", "High", "Medium", "Low"]
ATTACK_TYPES = [
    "SQL Injection","XSS Attack","Brute Force","Phishing","Ransomware",
    "DDoS","Port Scan","Privilege Escalation","Lateral Movement","Zero-Day",
    "Credential Stuffing","Command Injection","SSRF","XXE Injection","Log4Shell",
]
COUNTRIES = ["China","Russia","North Korea","Iran","USA","Germany","Brazil","India","UK","Anonymous"]
MITRE = ["T1059","T1078","T1110","T1190","T1566","T1486","T1071","T1021","T1055","T1003"]
ASSETS = ["web-srv-01","db-cluster-3","auth-svc","api-gw-prod","k8s-node-7","mail-relay","vpn-endpoint","cdn-edge"]

# ── Initialize FastAPI app ───────────────────────────────────────────────────
app = FastAPI(title="SentrySOC AI Backend", version="1.0.0")

@app.on_event("startup")
def on_startup():
    """Auto-create all database tables on startup if they don't exist."""
    from backend.database import Base, engine as db_engine
    Base.metadata.create_all(bind=db_engine)

# ── CORS Middleware ──────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Helpers ──────────────────────────────────────────────────────────────────
def log_action(db: Session, username: str, action: str, resource: str, ip: str, result: str):
    log_id = f"LOG-{random.randint(10000, 99999)}"
    db_log = models.AuditLog(
        log_id=log_id,
        user=username,
        action=action,
        resource=resource,
        ip=ip,
        result=result
    )
    db.add(db_log)
    db.commit()


# ── HEALTH CHECK ─────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok", "version": "1.0.0"}


# ── AUTHENTICATION ENDPOINTS ─────────────────────────────────────────────────

@app.post("/api/auth/signup", response_model=schemas.Token)
def signup(user_data: schemas.UserSignup, db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(models.User.email == user_data.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    hashed = auth.get_password_hash(user_data.password)
    parts = user_data.name.split()
    avatar = "".join([p[0].upper() for p in parts[:2]]) if len(parts) >= 2 else user_data.name[:2].upper()

    new_user = models.User(
        name=user_data.name,
        email=user_data.email,
        hashed_password=hashed,
        avatar=avatar,
        role="SOC Analyst",
        status="Active"
    )
    db.add(new_user)
    db.flush()

    default_settings = models.UserSettings(user_id=new_user.id, org_name="Acme Corp")
    db.add(default_settings)
    db.commit()

    log_action(db, new_user.name, "SIGNUP", "Authentication", "127.0.0.1", "Success")

    access_token = auth.create_access_token(data={"sub": new_user.email})
    return {"access_token": access_token, "token_type": "bearer"}


@app.post("/api/auth/login", response_model=schemas.Token)
def login(login_data: schemas.UserLogin, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == login_data.email).first()
    if not user or not auth.verify_password(login_data.password, user.hashed_password):
        log_action(db, login_data.email, "LOGIN_FAILED", "Authentication", "127.0.0.1", "Failed")
        raise HTTPException(status_code=400, detail="Incorrect email or password")

    if user.status != "Active":
        raise HTTPException(status_code=403, detail="User account is suspended")

    user.last_active = "Just now"
    db.commit()

    log_action(db, user.name, "LOGIN", "Authentication", "127.0.0.1", "Success")

    access_token = auth.create_access_token(data={"sub": user.email})
    return {"access_token": access_token, "token_type": "bearer"}


@app.get("/api/auth/me", response_model=schemas.UserResponse)
def get_me(current_user: models.User = Depends(auth.get_current_user)):
    return current_user


@app.put("/api/auth/me", response_model=schemas.UserResponse)
def update_profile(
    profile_data: schemas.UserProfileUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    if profile_data.name:
        current_user.name = profile_data.name
        if not profile_data.avatar:
            parts = profile_data.name.split()
            current_user.avatar = "".join([p[0].upper() for p in parts[:2]]) if len(parts) >= 2 else profile_data.name[:2].upper()

    if profile_data.email:
        email_taken = db.query(models.User).filter(
            models.User.email == profile_data.email,
            models.User.id != current_user.id
        ).first()
        if email_taken:
            raise HTTPException(status_code=400, detail="Email already taken")
        current_user.email = profile_data.email

    if profile_data.password:
        current_user.hashed_password = auth.get_password_hash(profile_data.password)

    if profile_data.avatar:
        current_user.avatar = profile_data.avatar

    db.commit()
    db.refresh(current_user)

    log_action(db, current_user.name, "PROFILE_UPDATED", "User Profile", "127.0.0.1", "Success")
    return current_user


# ── USERS & ROLES ─────────────────────────────────────────────────────────────

@app.get("/api/users", response_model=List[schemas.UserResponse])
def get_users(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    return db.query(models.User).order_by(models.User.id.asc()).all()


@app.post("/api/users/invite")
def invite_user(
    invite_data: schemas.UserInvite,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    if current_user.role != "Admin":
        raise HTTPException(status_code=403, detail="Only administrators can invite users")

    existing = db.query(models.User).filter(models.User.email == invite_data.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    name = invite_data.email.split("@")[0].title()
    avatar = name[:2].upper()
    dummy_pw = auth.get_password_hash("ChangeMe123!")

    invited = models.User(
        name=name,
        email=invite_data.email,
        hashed_password=dummy_pw,
        role=invite_data.role,
        status="Inactive",
        avatar=avatar,
        last_active="Never"
    )
    db.add(invited)
    db.flush()

    default_settings = models.UserSettings(user_id=invited.id)
    db.add(default_settings)
    db.commit()

    log_action(db, current_user.name, "USER_INVITED", f"Invite {invite_data.email}", "127.0.0.1", "Success")
    return {"message": f"Successfully invited {invite_data.email}"}


@app.put("/api/users/{user_id}/status")
def update_user_status(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    if current_user.role != "Admin":
        raise HTTPException(status_code=403, detail="Only administrators can manage user status")

    target_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")

    if target_user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot change your own status")

    target_user.status = "Inactive" if target_user.status == "Active" else "Active"
    db.commit()

    log_action(db, current_user.name, "USER_STATUS_UPDATED",
               f"User {target_user.email} -> {target_user.status}", "127.0.0.1", "Success")
    return {"message": f"User status updated to {target_user.status}"}


@app.put("/api/users/{user_id}/role")
def update_user_role(
    user_id: int,
    role_data: dict,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    if current_user.role != "Admin":
        raise HTTPException(status_code=403, detail="Only administrators can modify roles")

    target_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")

    new_role = role_data.get("role")
    if new_role not in ["Admin", "SOC Analyst", "Viewer"]:
        raise HTTPException(status_code=400, detail="Invalid role specified")

    target_user.role = new_role
    db.commit()

    log_action(db, current_user.name, "USER_ROLE_UPDATED",
               f"User {target_user.email} -> {new_role}", "127.0.0.1", "Success")
    return {"message": f"User role updated to {new_role}"}


# ── SETTINGS ─────────────────────────────────────────────────────────────────

@app.get("/api/auth/settings", response_model=schemas.SettingsResponse)
def get_settings(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    settings_obj = db.query(models.UserSettings).filter(
        models.UserSettings.user_id == current_user.id
    ).first()
    if not settings_obj:
        settings_obj = models.UserSettings(user_id=current_user.id)
        db.add(settings_obj)
        db.commit()
        db.refresh(settings_obj)
    return settings_obj


@app.put("/api/auth/settings", response_model=schemas.SettingsResponse)
def update_settings(
    settings_data: schemas.SettingsUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    settings_obj = db.query(models.UserSettings).filter(
        models.UserSettings.user_id == current_user.id
    ).first()
    if not settings_obj:
        settings_obj = models.UserSettings(user_id=current_user.id)
        db.add(settings_obj)

    for k, v in settings_data.model_dump(exclude_unset=True).items():
        setattr(settings_obj, k, v)

    db.commit()
    db.refresh(settings_obj)

    log_action(db, current_user.name, "CONFIG_CHANGED", "System Settings", "127.0.0.1", "Success")
    return settings_obj


@app.post("/api/auth/settings/rotate-key")
def rotate_api_key(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    settings_obj = db.query(models.UserSettings).filter(
        models.UserSettings.user_id == current_user.id
    ).first()
    if not settings_obj:
        settings_obj = models.UserSettings(user_id=current_user.id)
        db.add(settings_obj)

    new_key = f"sk-soc-{random.randint(1000,9999)}c{random.randint(10,99)}a2b"
    settings_obj.api_key = new_key
    db.commit()

    log_action(db, current_user.name, "API_KEY_ROTATED", "System Settings Keys", "127.0.0.1", "Success")
    return {"api_key": new_key}


# ── ALERTS ────────────────────────────────────────────────────────────────────

@app.get("/api/alerts", response_model=List[schemas.AlertResponse])
def get_alerts(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    alerts = db.query(models.Alert).order_by(models.Alert.time.desc()).all()

    # Simulate live threat feed: occasionally inject a new alert
    if len(alerts) < 100 and random.random() < 0.1:
        new_id = f"ALT-{random.randint(10000, 99999)}"
        # Avoid duplicate IDs
        if not db.query(models.Alert).filter(models.Alert.id == new_id).first():
            new_alert = models.Alert(
                id=new_id,
                type=random.choice(ATTACK_TYPES),
                severity=random.choice(SEVERITIES),
                source=f"{random.randint(1,255)}.{random.randint(1,255)}.{random.randint(1,255)}.{random.randint(1,255)}",
                target=random.choice(ASSETS),
                country=random.choice(COUNTRIES),
                mitre=random.choice(MITRE),
                status="New",
                count=random.randint(1, 50),
                time=datetime.datetime.utcnow()
            )
            db.add(new_alert)
            db.commit()
            db.refresh(new_alert)
            alerts.insert(0, new_alert)

    return alerts


@app.put("/api/alerts/{alert_id}", response_model=schemas.AlertResponse)
def update_alert_status(
    alert_id: str,
    status_payload: schemas.AlertUpdateStatus,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    alert = db.query(models.Alert).filter(models.Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    valid_statuses = ["New", "In Progress", "Resolved", "Escalated"]
    if status_payload.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")

    alert.status = status_payload.status
    db.commit()
    db.refresh(alert)

    log_action(db, current_user.name,
               f"ALERT_{status_payload.status.upper().replace(' ', '_')}",
               f"Alert {alert_id}", "127.0.0.1", "Success")
    return alert


# ── INCIDENTS ────────────────────────────────────────────────────────────────

@app.get("/api/incidents", response_model=List[schemas.IncidentResponse])
def get_incidents(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    return db.query(models.Incident).order_by(models.Incident.id.desc()).all()


@app.post("/api/incidents", response_model=schemas.IncidentResponse)
def create_incident(
    incident_data: schemas.IncidentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    highest_inc = db.query(models.Incident).order_by(models.Incident.id.desc()).first()
    next_num = 1
    if highest_inc:
        try:
            next_num = int(highest_inc.id.split("-")[1]) + 1
        except (IndexError, ValueError):
            next_num = random.randint(100, 999)

    inc_id = f"INC-{str(next_num).zfill(4)}"

    new_inc = models.Incident(
        id=inc_id,
        title=incident_data.title,
        severity=incident_data.severity,
        assignee=incident_data.assignee or "Unassigned",
        status="Open",
        score=incident_data.score or 50,
        alerts=random.randint(1, 5)
    )
    db.add(new_inc)
    db.commit()
    db.refresh(new_inc)

    log_action(db, current_user.name, "INCIDENT_CREATED", f"Incident {inc_id}", "127.0.0.1", "Success")
    return new_inc


@app.put("/api/incidents/{incident_id}", response_model=schemas.IncidentResponse)
def update_incident(
    incident_id: str,
    incident_data: schemas.IncidentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    for k, v in incident_data.model_dump(exclude_unset=True).items():
        setattr(incident, k, v)

    incident.updated = datetime.datetime.utcnow()
    db.commit()
    db.refresh(incident)

    log_action(db, current_user.name, "INCIDENT_UPDATED", f"Incident {incident_id}", "127.0.0.1", "Success")
    return incident


# ── AUDIT LOGS ────────────────────────────────────────────────────────────────

@app.get("/api/audit-logs", response_model=List[schemas.AuditLogResponse])
def get_audit_logs(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    return db.query(models.AuditLog).order_by(models.AuditLog.time.desc()).limit(200).all()


# ── ANALYTICS ────────────────────────────────────────────────────────────────

@app.get("/api/analytics")
def get_analytics_data(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    alerts = db.query(models.Alert).all()
    incidents = db.query(models.Incident).all()

    variance = random.randint(-5, 5)

    active_threats = len([i for i in incidents if i.status != "Resolved"])
    events_hour = len(alerts) * 8 + random.randint(10, 80)
    blocked_attacks = len(alerts) * 15 + random.randint(50, 150)

    risk_score = 50
    if incidents:
        risk_score = int(sum(i.score for i in incidents) / len(incidents))
    risk_score = max(10, min(100, risk_score + variance))

    sev_counts = {
        "Critical": len([a for a in alerts if a.severity == "Critical"]),
        "High": len([a for a in alerts if a.severity == "High"]),
        "Medium": len([a for a in alerts if a.severity == "Medium"]),
        "Low": len([a for a in alerts if a.severity == "Low"]),
    }

    attack_counts: dict = {}
    for a in alerts:
        attack_counts[a.type] = attack_counts.get(a.type, 0) + 1

    top_attacks = sorted(
        [{"name": k, "count": v} for k, v in attack_counts.items()],
        key=lambda x: x["count"],
        reverse=True
    )[:5]

    hourly_volume = [random.randint(20, 200) for _ in range(24)]
    trend_labels = ["00", "04", "08", "12", "16", "20", "Now"]
    trend_critical = [random.randint(5, 20) for _ in range(7)]
    trend_high = [random.randint(10, 40) for _ in range(7)]
    trend_medium = [random.randint(15, 60) for _ in range(7)]

    days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    weekly_threats = [
        {
            "day": day,
            "events": random.randint(500, 2000),
            "threats": random.randint(5, 30),
            "blocked": random.randint(50, 200),
            "mttr": round(random.uniform(2.0, 8.0), 1),
            "status": random.choice(["Resolved", "Investigating", "Contained"]),
        }
        for day in days
    ]

    return {
        "kpis": {
            "events": events_hour,
            "threats": active_threats,
            "blocked": blocked_attacks,
            "score": risk_score,
        },
        "severity": sev_counts,
        "topAttacks": top_attacks,
        "hourlyVolume": hourly_volume,
        "trendData": {
            "labels": trend_labels,
            "critical": trend_critical,
            "high": trend_high,
            "medium": trend_medium,
        },
        "weeklyThreats": weekly_threats,
    }


# ── AI COPILOT ────────────────────────────────────────────────────────────────

@app.post("/api/copilot/chat", response_model=schemas.ChatMessage)
async def ask_copilot(
    chat_request: schemas.ChatRequest,
    current_user: models.User = Depends(auth.get_current_user)
):
    if not settings.ANTHROPIC_API_KEY:
        last_msg = chat_request.messages[-1].content.lower() if chat_request.messages else ""
        reply = "⚠️ Anthropic API key is not configured. Running in demo mode.\n\n"
        if "sql injection" in last_msg or "detect" in last_msg:
            reply += "### SQL Injection Detection\nMonitor for inputs containing `'`, `--`, or `UNION SELECT`. Enable WAF rules and parameterized queries across all DB interfaces."
        elif "sigma" in last_msg or "lateral movement" in last_msg:
            reply += "### Sigma Rule: Lateral Movement\n```yaml\ntitle: Lateral Movement via PowerShell\ndetection:\n  selection:\n    Image|endswith: '\\\\powershell.exe'\n    CommandLine|contains: 'Invoke-Command -ComputerName'\n  condition: selection\nlevel: high\n```"
        else:
            reply += f"Demo response for: \"{chat_request.messages[-1].content if chat_request.messages else ''}\" — add ANTHROPIC_API_KEY in .env to enable live Claude AI."
        return {"role": "assistant", "content": reply}

    try:
        system_prompt = (
            "You are SentrySOC AI, an expert cybersecurity analyst assistant integrated into an enterprise "
            "Security Operations Center (SOC) platform. Help analysts analyze alerts, explain attack techniques, "
            "generate detection rules (Sigma, YARA, Snort), suggest remediation steps, and interpret threat intelligence. "
            "Use technical but clear language. Format with markdown when helpful. Be concise but thorough."
        )

        formatted_msgs = [
            {"role": m.role, "content": m.content}
            for m in chat_request.messages
            if m.role in ["user", "assistant"]
        ]

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": settings.ANTHROPIC_API_KEY,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json={
                    "model": "claude-3-5-sonnet-20241022",
                    "max_tokens": 1024,
                    "system": system_prompt,
                    "messages": formatted_msgs,
                },
            )

        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail=f"Claude API Error: {resp.text}")

        data = resp.json()
        content_text = data["content"][0]["text"]
        return {"role": "assistant", "content": content_text}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal Server Error during Claude request: {str(e)}")


# ── MALWARE ANALYZER ─────────────────────────────────────────────────────────

@app.post("/api/analyzer/upload", response_model=schemas.AnalyzerResponse)
async def analyze_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    file_content = await file.read()
    file_size = len(file_content)
    content_type = file.content_type or "application/octet-stream"
    filename = file.filename or "unknown"

    log_action(db, current_user.name, "MALWARE_ANALYSIS_SUBMISSION",
               f"Analyzed file {filename} ({file_size} bytes)", "127.0.0.1", "Success")

    if not settings.ANTHROPIC_API_KEY:
        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "unknown"
        score = random.randint(65, 95) if ext in ["exe", "dll", "zip", "js", "vbs"] else random.randint(10, 45)
        level = "Critical" if score > 75 else "High" if score > 55 else "Medium" if score > 30 else "Low"
        return {
            "riskScore": score,
            "riskLevel": level,
            "threatCategory": random.choice(ATTACK_TYPES),
            "indicators": [
                "Entropy of binary sections exceeds normal limits (obfuscation detected)",
                f"Suspicious payload references found matching .{ext} conventions",
                "Attempts to map local system processes or credentials detected",
            ],
            "artifacts": [
                f"evil-c2-channel.{ext}.ru",
                f"185.220.101.{random.randint(1, 99)}",
            ],
            "recommendations": [
                f"Quarantine {filename} in isolated storage immediately",
                "Perform host-based endpoint forensics scan on source system",
                "Block connection to outbound C2 IPs at local firewalls",
            ],
            "summary": (
                f"DEMO MODE: Analysis of {filename} indicates suspicious characteristics. "
                "Configure ANTHROPIC_API_KEY in .env to enable live AI-powered analysis."
            ),
        }

    try:
        prompt = f"""You are a professional malware analyst. Analyze this file submission:
filename="{filename}"
size={file_size} bytes
type="{content_type}"

Provide a realistic malware forensics analysis.
Respond ONLY with a valid JSON object — no markdown, no code fences, no preamble.
Required structure:
{{
  "riskScore": 85,
  "riskLevel": "Critical",
  "threatCategory": "Ransomware",
  "indicators": ["High entropy detected", "Registry modifications to startup keys"],
  "artifacts": ["malware-c2-endpoint.org", "185.200.52.12"],
  "recommendations": ["Quarantine file immediately", "Isolate host from LAN"],
  "summary": "Detailed summary of the threat."
}}"""

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": settings.ANTHROPIC_API_KEY,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json={
                    "model": "claude-3-5-sonnet-20241022",
                    "max_tokens": 1024,
                    "messages": [{"role": "user", "content": prompt}],
                },
            )

        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail=f"Claude API Error: {resp.text}")

        data = resp.json()
        raw_text = data["content"][0]["text"].strip()

        # Strip markdown fences if model wrapped output
        if raw_text.startswith("```"):
            lines = raw_text.split("\n")
            lines = lines[1:] if lines[0].startswith("```") else lines
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            raw_text = "\n".join(lines).strip()

        analysis = json.loads(raw_text)
        return analysis

    except json.JSONDecodeError:
        return {
            "riskScore": 75,
            "riskLevel": "High",
            "threatCategory": "Unknown",
            "indicators": ["Analysis parsing error — manual review required"],
            "artifacts": [],
            "recommendations": ["Review file manually with a sandbox environment"],
            "summary": f"AI analysis returned but could not be parsed for {filename}. Manual inspection recommended.",
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal Server Error during malware analysis: {str(e)}")
