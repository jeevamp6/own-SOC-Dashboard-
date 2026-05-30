import random
import datetime
from sqlalchemy.orm import Session
from backend.database import engine, Base, SessionLocal
from backend import models, auth

SEVERITIES = ["Critical", "High", "Medium", "Low"]
ATTACK_TYPES = [
    "SQL Injection","XSS Attack","Brute Force","Phishing","Ransomware",
    "DDoS","Port Scan","Privilege Escalation","Lateral Movement","Zero-Day",
    "Credential Stuffing","Command Injection","SSRF","XXE Injection","Log4Shell",
]
COUNTRIES = ["China","Russia","North Korea","Iran","USA","Germany","Brazil","India","UK","Anonymous"]
MITRE = ["T1059","T1078","T1110","T1190","T1566","T1486","T1071","T1021","T1055","T1003"]
ASSETS = ["web-srv-01","db-cluster-3","auth-svc","api-gw-prod","k8s-node-7","mail-relay","vpn-endpoint","cdn-edge"]

USERS_LIST = [
    {"name": "Alex Chen", "email": "alex.chen@corp.com", "role": "Admin", "status": "Active", "avatar": "AC", "last": "2 min ago"},
    {"name": "Sarah Kim", "email": "sarah.kim@corp.com", "role": "SOC Analyst", "status": "Active", "avatar": "SK", "last": "15 min ago"},
    {"name": "Marcus Reid", "email": "m.reid@corp.com", "role": "SOC Analyst", "status": "Active", "avatar": "MR", "last": "1 hr ago"},
    {"name": "Priya Patel", "email": "p.patel@corp.com", "role": "Viewer", "status": "Inactive", "avatar": "PP", "last": "2 days ago"},
    {"name": "Tom Novak", "email": "t.novak@corp.com", "role": "SOC Analyst", "status": "Active", "avatar": "TN", "last": "30 min ago"},
]

def gen_alert(idx):
    # Generates a predictable initial set of alerts
    severity = random.choice(SEVERITIES)
    type_ = random.choice(ATTACK_TYPES)
    source = f"{random.randint(1,255)}.{random.randint(1,255)}.{random.randint(1,255)}.{random.randint(1,255)}"
    target = random.choice(ASSETS)
    country = random.choice(COUNTRIES)
    mitre_tech = random.choice(MITRE)
    time_val = datetime.datetime.utcnow() - datetime.timedelta(seconds=random.randint(100, 36000))
    status = random.choice(["New", "In Progress", "Resolved", "Escalated"])
    count = random.randint(1, 500)
    
    return models.Alert(
        id=f"ALT-{random.randint(10000, 99999)}",
        type=type_,
        severity=severity,
        source=source,
        target=target,
        country=country,
        mitre=mitre_tech,
        time=time_val,
        status=status,
        count=count
    )

def gen_incident(idx):
    severity = random.choice(SEVERITIES)
    type_ = random.choice(ATTACK_TYPES)
    target = random.choice(ASSETS)
    status = random.choice(["Open", "Investigating", "Contained", "Resolved"])
    assignee = random.choice(["Alex Chen", "Sarah Kim", "Marcus Reid", "Unassigned"])
    created = datetime.datetime.utcnow() - datetime.timedelta(hours=random.randint(2, 72))
    updated = datetime.datetime.utcnow() - datetime.timedelta(minutes=random.randint(5, 120))
    alerts_count = random.randint(1, 25)
    score = random.randint(30, 99)
    
    return models.Incident(
        id=f"INC-{str(idx).zfill(4)}",
        title=f"{type_} on {target}",
        severity=severity,
        status=status,
        assignee=assignee,
        created=created,
        updated=updated,
        alerts=alerts_count,
        score=score
    )

def init_db():
    print("Creating tables in PostgreSQL...")
    Base.metadata.create_all(bind=engine)
    
    db: Session = SessionLocal()
    try:
        # Check if database is already seeded
        if db.query(models.User).first() is not None:
            print("Database already contains user data. Skipping seeder.")
            return

        print("Seeding database...")
        
        # 1. Create Users & Settings
        created_users = []
        for idx, u_data in enumerate(USERS_LIST):
            hashed_pw = auth.get_password_hash("password123")
            user = models.User(
                name=u_data["name"],
                email=u_data["email"],
                hashed_password=hashed_pw,
                role=u_data["role"],
                status=u_data["status"],
                avatar=u_data["avatar"],
                last_active=u_data["last"]
            )
            db.add(user)
            db.flush() # flush to get user.id
            
            # Seed Settings for each user
            settings = models.UserSettings(
                user_id=user.id,
                org_name="Acme Corp" if user.role == "Admin" else f"{user.name.split()[0]}'s Lab",
                api_key=f"sk-soc-{random.randint(1000, 9999)}c{random.randint(10, 99)}a2b",
                webhook_url="https://hooks.acme.com/soc",
                alert_threshold="High",
                email_notifs=True,
                slack_notifs=False,
                auto_block=True,
                retention_days=90,
                mfa_required=True,
                sso_enabled=False
            )
            db.add(settings)
            created_users.append(user)

        # 2. Seed Alerts
        print("Seeding 35 alerts...")
        for i in range(35):
            alert = gen_alert(i)
            db.add(alert)
            
        # 3. Seed Incidents
        print("Seeding 12 incidents...")
        for i in range(1, 13):
            incident = gen_incident(i)
            db.add(incident)
            
        # 4. Seed Audit Logs
        print("Seeding audit logs...")
        actions = ["LOGIN", "ALERT_RESOLVED", "INCIDENT_CREATED", "USER_INVITED", "CONFIG_CHANGED", "RULE_UPDATED", "EXPORT_CSV", "API_KEY_ROTATED", "THREAT_BLOCKED"]
        resources = ["Alert Queue", "Incident INC-0042", "Settings", "User Management", "API Keys", "Threat Intel"]
        for i in range(20):
            log = models.AuditLog(
                log_id=f"LOG-{random.randint(10000, 99999)}",
                user=random.choice(USERS_LIST)["name"],
                action=random.choice(actions),
                resource=random.choice(resources),
                ip=f"10.0.{random.randint(1, 20)}.{random.randint(1, 100)}",
                result=random.choice(["Success", "Success", "Success", "Failed"]),
                time=datetime.datetime.utcnow() - datetime.timedelta(minutes=random.randint(5, 1440))
            )
            db.add(log)
            
        db.commit()
        print("Seeding complete successfully!")
    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise e
    finally:
        db.close()

if __name__ == "__main__":
    init_db()
