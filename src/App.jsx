import { useState, useEffect, useRef, useCallback } from "react";
import { HashRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";
import axios from "axios";

// ─── Axios Global Configuration ────────────────────────────────────────────
const API_URL = "http://localhost:8000";
axios.defaults.baseURL = API_URL;

// Set authorization token from localStorage if it exists and is valid
const token = localStorage.getItem("token");
if (token && token !== "undefined" && token !== "null") {
  axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
}

// ─── Utility helpers ───────────────────────────────────────────────────────
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const randFloat = (min, max) => +(Math.random() * (max - min) + min).toFixed(1);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmt = (n) => n.toLocaleString();

const SEVERITIES = ["Critical", "High", "Medium", "Low"];
const SEV_COLORS = {
  Critical: "#ff3b5c",
  High: "#ff8c00",
  Medium: "#ffd700",
  Low: "#00d4aa",
};
const SEV_BG = {
  Critical: "rgba(255,59,92,0.15)",
  High: "rgba(255,140,0,0.15)",
  Medium: "rgba(255,215,0,0.12)",
  Low: "rgba(0,212,170,0.12)",
};
const ATTACK_TYPES = [
  "SQL Injection","XSS Attack","Brute Force","Phishing","Ransomware",
  "DDoS","Port Scan","Privilege Escalation","Lateral Movement","Zero-Day",
  "Credential Stuffing","Command Injection","SSRF","XXE Injection","Log4Shell",
];
const COUNTRIES = ["China","Russia","North Korea","Iran","USA","Germany","Brazil","India","UK","Anonymous"];
const MITRE = ["T1059","T1078","T1110","T1190","T1566","T1486","T1071","T1021","T1055","T1003"];
const ASSETS = ["web-srv-01","db-cluster-3","auth-svc","api-gw-prod","k8s-node-7","mail-relay","vpn-endpoint","cdn-edge"];

// ─── Styles ────────────────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Outfit:wght@300;400;500;600;700&display=swap');
  *{box-sizing:border-box;margin:0;padding:0}
  :root{
    --bg0:#080b10;--bg1:#0d1117;--bg2:#141921;--bg3:#1a2232;
    --border:#1e2d40;--border2:#243347;
    --text1:#e8edf5;--text2:#8899aa;--text3:#4a5a6e;
    --accent:#00d4ff;--accent2:#7b4fff;--accent3:#ff3b5c;
    --success:#00d4aa;--warn:#ffd700;--danger:#ff3b5c;
    --grad1:linear-gradient(135deg,#00d4ff22,#7b4fff22);
  }
  body{font-family:'Outfit',sans-serif;background:var(--bg0);color:var(--text1);overflow-x:hidden}
  ::-webkit-scrollbar{width:4px;height:4px}
  ::-webkit-scrollbar-track{background:var(--bg1)}
  ::-webkit-scrollbar-thumb{background:var(--border2);border-radius:4px}
  input,select,textarea{font-family:inherit}
  body{font-family:'Outfit',sans-serif}
`;

// ─── Micro components ──────────────────────────────────────────────────────
const SevBadge = ({ sev, small }) => (
  <span style={{
    display:"inline-flex",alignItems:"center",gap:4,
    padding: small ? "2px 7px" : "3px 9px",
    borderRadius:20,fontSize: small?10:11,fontWeight:600,letterSpacing:.5,
    background: SEV_BG[sev], color: SEV_COLORS[sev],
    border:`1px solid ${SEV_COLORS[sev]}33`,
  }}>
    <span style={{width:5,height:5,borderRadius:"50%",background:SEV_COLORS[sev]}}/>
    {sev}
  </span>
);

const StatusBadge = ({status}) => {
  const map={Open:"#ff3b5c",Investigating:"#ffd700","In Progress":"#ffd700",
    Contained:"#00d4ff",Resolved:"#00d4aa",New:"#7b4fff",Escalated:"#ff8c00",Active:"#00d4aa",Inactive:"#4a5a6e"};
  const c=map[status]||"#8899aa";
  return <span style={{display:"inline-flex",alignItems:"center",gap:4,padding:"2px 8px",borderRadius:20,
    fontSize:11,fontWeight:600,background:`${c}18`,color:c,border:`1px solid ${c}33`}}>
    <span style={{width:4,height:4,borderRadius:"50%",background:c}}/>
    {status}
  </span>;
};

const Card = ({children,style,glow}) => (
  <div style={{
    background:"var(--bg1)",border:"1px solid var(--border)",borderRadius:12,padding:"18px 20px",
    boxShadow: glow ? `0 0 20px ${glow}18` : "none",
    transition:"border-color .2s",
    ...style
  }}>{children}</div>
);

const KpiCard = ({label,value,delta,icon,color,sub}) => (
  <Card style={{flex:1,minWidth:160}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
      <div>
        <div style={{fontSize:12,color:"var(--text2)",marginBottom:6,fontWeight:500,letterSpacing:.5}}>{label}</div>
        <div style={{fontSize:28,fontWeight:700,letterSpacing:-1,color:"var(--text1)"}}>{value}</div>
        {sub && <div style={{fontSize:11,color:"var(--text3)",marginTop:3}}>{sub}</div>}
        {delta && <div style={{fontSize:12,color:delta>0?"#ff3b5c":"#00d4aa",marginTop:4,fontWeight:500}}>
          {delta>0?"↑":"↓"} {Math.abs(delta)}% vs last hour
        </div>}
      </div>
      <div style={{width:40,height:40,borderRadius:10,background:`${color}20`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>{icon}</div>
    </div>
  </Card>
);

const Sparkline = ({data,color}) => {
  const max=Math.max(...data),min=Math.min(...data);
  const pts=data.map((v,i)=>`${(i/(data.length-1))*100},${100-((v-min)/(max-min||1))*80}`).join(" ");
  return <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{width:"100%",height:40,display:"block"}}>
    <polyline fill="none" stroke={color} strokeWidth="2" points={pts}/>
    <polyline fill={`${color}18`} stroke="none"
      points={`0,100 ${pts} 100,100`}/>
  </svg>;
};

const ProgressBar = ({value,color,label}) => (
  <div>
    <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:4}}>
      <span style={{color:"var(--text2)"}}>{label}</span>
      <span style={{color,fontWeight:600}}>{value}%</span>
    </div>
    <div style={{height:5,borderRadius:4,background:"var(--bg2)"}}>
      <div style={{height:"100%",borderRadius:4,width:`${value}%`,background:`linear-gradient(90deg,${color},${color}cc)`,transition:"width 1s ease"}}/>
    </div>
  </div>
);

const Pulse = ({active}) => <span style={{
  display:"inline-block",width:7,height:7,borderRadius:"50%",
  background: active ? "var(--success)" : "var(--text3)",
  boxShadow: active ? "0 0 6px var(--success)" : "none",
  animation: active ? "pulse 2s infinite" : "none",
}}/>;

// ─── Toast ─────────────────────────────────────────────────────────────────
const Toast = ({toasts}) => (
  <div style={{position:"fixed",top:70,right:20,zIndex:9999,display:"flex",flexDirection:"column",gap:8}}>
    {toasts.map(t=>(
      <div key={t.id} style={{
        background:"var(--bg2)",border:`1px solid ${t.type==="error"?"var(--danger)":t.type==="warn"?"var(--warn)":"var(--success)"}44`,
        borderLeft:`3px solid ${t.type==="error"?"var(--danger)":t.type==="warn"?"var(--warn)":"var(--success)"}`,
        padding:"10px 16px",borderRadius:8,fontSize:13,color:"var(--text1)",
        minWidth:280,maxWidth:380,backdropFilter:"blur(8px)",
        animation:"slideIn .3s ease",boxShadow:"0 4px 16px #00000044"
      }}>
        <div style={{fontWeight:600,marginBottom:2}}>{t.title}</div>
        <div style={{color:"var(--text2)",fontSize:12}}>{t.msg}</div>
      </div>
    ))}
  </div>
);

// ─── Sidebar ───────────────────────────────────────────────────────────────
const NAV = [
  {id:"dashboard",path:"/",icon:"⬡",label:"Dashboard"},
  {id:"alerts",path:"/alerts",icon:"◈",label:"Alerts"},
  {id:"incidents",path:"/incidents",icon:"◎",label:"Incidents"},
  {id:"threat",path:"/threat",icon:"◉",label:"Threat Intel"},
  {id:"copilot",path:"/copilot",icon:"✦",label:"AI Copilot"},
  {id:"analyzer",path:"/analyzer",icon:"⬢",label:"File Analyzer"},
  {id:"analytics",path:"/analytics",icon:"◇",label:"Analytics"},
  {id:"users",path:"/users",icon:"◈",label:"Users & Roles"},
  {id:"settings",path:"/settings",icon:"⊙",label:"Settings"},
  {id:"audit",path:"/audit",icon:"≡",label:"Audit Logs"},
];

const Sidebar = ({collapsed, setCollapsed, activeTab}) => {
  const navigate = useNavigate();
  return (
    <div style={{
      width: collapsed ? 60 : 220,
      background:"var(--bg1)",
      borderRight:"1px solid var(--border)",
      display:"flex",flexDirection:"column",
      transition:"width .25s ease",
      flexShrink:0,
      height:"100vh",position:"sticky",top:0,
      overflow:"hidden",
    }}>
      <div style={{padding:"16px 12px",borderBottom:"1px solid var(--border)",display:"flex",alignItems:"center",gap:10,height:56,cursor:"pointer"}} onClick={()=>navigate("/")}>
        <div style={{
          width:32,height:32,borderRadius:8,flexShrink:0,
          background:"linear-gradient(135deg,#00d4ff,#7b4fff)",
          display:"flex",alignItems:"center",justifyContent:"center",
          fontSize:14,fontWeight:700,color:"#fff",
        }}>S</div>
        {!collapsed && <div>
          <div style={{fontSize:13,fontWeight:700,color:"var(--accent)",letterSpacing:.5}}>SentrySOC</div>
          <div style={{fontSize:10,color:"var(--text3)",letterSpacing:.5}}>AI PLATFORM</div>
        </div>}
      </div>
      <nav style={{flex:1,padding:"12px 8px",overflowY:"auto"}}>
        {NAV.map(n=>(
          <button key={n.id} onClick={()=>navigate(n.path)}
            style={{
              display:"flex",alignItems:"center",gap:10,width:"100%",
              padding: collapsed ? "9px 0" : "9px 12px",
              borderRadius:8,marginBottom:2,border:"none",cursor:"pointer",
              background: activeTab===n.id ? "linear-gradient(90deg,var(--accent)18,transparent)" : "transparent",
              color: activeTab===n.id ? "var(--accent)" : "var(--text2)",
              fontSize:13,fontWeight: activeTab===n.id ? 600 : 400,
              borderLeft: activeTab===n.id ? "2px solid var(--accent)" : "2px solid transparent",
              transition:"all .15s",textAlign:"left",
              justifyContent: collapsed ? "center" : "flex-start",
            }}>
            <span style={{fontSize:15,flexShrink:0}}>{n.icon}</span>
            {!collapsed && <span>{n.label}</span>}
          </button>
        ))}
      </nav>
      <div style={{padding:"12px 8px",borderTop:"1px solid var(--border)"}}>
        <button onClick={()=>setCollapsed(!collapsed)}
          style={{display:"flex",alignItems:"center",justifyContent:"center",
            width:"100%",padding:8,borderRadius:8,border:"1px solid var(--border)",
            background:"transparent",color:"var(--text3)",cursor:"pointer",fontSize:13}}>
          {collapsed ? "▶" : "◀ Collapse"}
        </button>
      </div>
    </div>
  );
};

// ─── Topbar ────────────────────────────────────────────────────────────────
const Topbar = ({alerts, user, logout, addToast}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const navigate = useNavigate();
  const newAlerts = alerts.filter(a=>a.status==="New").slice(0,5);

  return (
    <div style={{
      height:56,background:"var(--bg1)",borderBottom:"1px solid var(--border)",
      display:"flex",alignItems:"center",padding:"0 20px",gap:16,
      position:"sticky",top:0,zIndex:100,
    }}>
      <div style={{flex:1}}>
        <div style={{
          display:"flex",alignItems:"center",gap:8,
          background:"var(--bg2)",border:"1px solid var(--border)",
          borderRadius:8,padding:"6px 12px",maxWidth:400,
        }}>
          <span style={{color:"var(--text3)",fontSize:13}}>⌕</span>
          <input 
            placeholder="Search alerts, IPs, hostnames..."
            style={{border:"none",background:"transparent",color:"var(--text1)",fontSize:13,outline:"none",flex:1}}/>
        </div>
      </div>
      <div style={{display:"flex",alignItems:"center",gap:4,fontSize:11,color:"var(--text3)"}}>
        <Pulse active/> <span style={{color:"var(--success)"}}>LIVE</span>
      </div>
      <button onClick={()=>addToast("Sync","Data successfully synchronized","success")}
        style={{background:"transparent",border:"none",color:"var(--text2)",cursor:"pointer",fontSize:16}}>↻</button>
      <div style={{position:"relative"}}>
        <button onClick={()=>setNotifOpen(!notifOpen)}
          style={{background:"transparent",border:"none",color:"var(--text2)",cursor:"pointer",fontSize:16,position:"relative"}}>
          🔔
          {newAlerts.length>0 && <span style={{
            position:"absolute",top:-2,right:-2,width:16,height:16,
            background:"var(--danger)",borderRadius:"50%",fontSize:9,
            color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:700,
          }}>{newAlerts.length}</span>}
        </button>
        {notifOpen && (
          <div style={{
            position:"absolute",top:"calc(100% + 8px)",right:0,width:320,
            background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:10,
            boxShadow:"0 8px 32px #00000066",zIndex:200,
          }}>
            <div style={{padding:"12px 16px",borderBottom:"1px solid var(--border)",fontSize:13,fontWeight:600}}>
              Notifications <span style={{color:"var(--danger)",marginLeft:6}}>{newAlerts.length} new</span>
            </div>
            {newAlerts.map(a=>(
              <div key={a.id} onClick={()=>{setNotifOpen(false);navigate("/alerts");}}
                style={{padding:"10px 16px",borderBottom:"1px solid var(--border)",cursor:"pointer",
                  display:"flex",gap:10,alignItems:"flex-start",transition:"background .15s"}}
                onMouseEnter={e=>e.currentTarget.style.background="var(--bg3)"}
                onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                <span style={{fontSize:18,marginTop:1}}>⚠</span>
                <div>
                  <div style={{fontSize:12,fontWeight:600}}>{a.type}</div>
                  <div style={{fontSize:11,color:"var(--text2)"}}>From {a.source} → {a.target}</div>
                  <div style={{fontSize:10,color:"var(--text3)",marginTop:2}}>{new Date(a.time).toLocaleTimeString()}</div>
                </div>
                <SevBadge sev={a.severity} small/>
              </div>
            ))}
            <div style={{padding:"10px 16px",fontSize:12,color:"var(--accent)",cursor:"pointer",textAlign:"center"}}
              onClick={()=>{setNotifOpen(false);navigate("/alerts");}}>
              View all alerts →
            </div>
          </div>
        )}
      </div>
      
      {/* Profile menu drop */}
      <div style={{position:"relative"}}>
        <div onClick={()=>setProfileOpen(!profileOpen)} style={{
          display:"flex",alignItems:"center",gap:8,padding:"4px 10px",
          borderRadius:8,background:"var(--bg2)",border:"1px solid var(--border)",cursor:"pointer",
        }}>
          <div style={{width:26,height:26,borderRadius:6,background:"linear-gradient(135deg,#00d4ff,#7b4fff)",
            display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700}}>{user?.avatar}</div>
          <div>
            <div style={{fontSize:12,fontWeight:600,lineHeight:1.2}}>{user?.name}</div>
            <div style={{fontSize:10,color:"var(--accent)",lineHeight:1}}>{user?.role}</div>
          </div>
          <span style={{color:"var(--text3)",fontSize:10}}>▾</span>
        </div>
        {profileOpen && (
          <div style={{
            position:"absolute",top:"calc(100% + 8px)",right:0,width:160,
            background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:8,
            boxShadow:"0 8px 32px #00000066",zIndex:200,overflow:"hidden"
          }}>
            <button onClick={()=>{setProfileOpen(false);navigate("/settings");}}
              style={{width:"100%",padding:"10px 14px",background:"transparent",border:"none",color:"var(--text1)",fontSize:12,textAlign:"left",cursor:"pointer",transition:"background .1s"}}
              onMouseEnter={e=>e.target.style.background="var(--bg3)"}
              onMouseLeave={e=>e.target.style.background="transparent"}>Profile Settings</button>
            <button onClick={()=>{setProfileOpen(false);logout();}}
              style={{width:"100%",padding:"10px 14px",background:"transparent",border:"none",color:"var(--danger)",fontSize:12,textAlign:"left",cursor:"pointer",transition:"background .1s"}}
              onMouseEnter={e=>e.target.style.background="var(--bg3)"}
              onMouseLeave={e=>e.target.style.background="transparent"}>Logout</button>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Charts (canvas-based sparklines and bar charts) ──────────────────────
const MiniBarChart = ({data,colors,labels,height=80}) => {
  const canvasRef = useRef(null);
  useEffect(()=>{
    const canvas=canvasRef.current; if(!canvas)return;
    const ctx=canvas.getContext("2d");
    const W=canvas.width,H=canvas.height;
    ctx.clearRect(0,0,W,H);
    if (!data || data.length === 0) return;
    const max=Math.max(...data)*1.15 || 1;
    const bw=Math.floor(W/data.length)-4;
    data.forEach((v,i)=>{
      const x=i*(W/data.length)+2;
      const bh=(v/max)*H*0.85;
      const y=H-bh;
      const grad=ctx.createLinearGradient(0,y,0,H);
      grad.addColorStop(0,colors[i%colors.length]);
      grad.addColorStop(1,colors[i%colors.length]+"44");
      ctx.fillStyle=grad;
      ctx.beginPath();
      ctx.roundRect(x,y,bw,bh,3);
      ctx.fill();
    });
  },[data]);
  return <canvas ref={canvasRef} width={280} height={height} style={{width:"100%",height}}/>;
};

const LineChart = ({datasets,labels,height=120}) => {
  const canvasRef = useRef(null);
  useEffect(()=>{
    const canvas=canvasRef.current; if(!canvas)return;
    const ctx=canvas.getContext("2d");
    const W=canvas.width,H=canvas.height,pad=20;
    ctx.clearRect(0,0,W,H);
    ctx.strokeStyle="#1e2d4044";ctx.lineWidth=1;
    for(let i=0;i<5;i++){
      const y=pad+(H-pad*2)*(i/4);
      ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(W-pad,y);ctx.stroke();
    }
    if (!datasets || datasets.length === 0) return;
    const allVals = datasets.flatMap(d=>d.data || []);
    if (allVals.length === 0) return;
    const max = Math.max(...allVals)*1.1 || 1;
    datasets.forEach(ds=>{
      if (!ds || !ds.data || ds.data.length === 0) return;
      const pts=ds.data.map((v,i)=>({
        x:pad+(ds.data.length > 1 ? (i/(ds.data.length-1))*(W-pad*2) : (W-pad*2)/2),
        y:H-pad-(v/max)*(H-pad*2)
      }));
      if (pts.length === 0) return;
      ctx.strokeStyle=ds.color;ctx.lineWidth=2;ctx.beginPath();
      pts.forEach((p,i)=>i===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y));
      ctx.stroke();
      const grad=ctx.createLinearGradient(0,0,0,H);
      grad.addColorStop(0,ds.color+"44");grad.addColorStop(1,"transparent");
      ctx.fillStyle=grad;ctx.beginPath();
      ctx.moveTo(pts[0].x,H-pad);
      pts.forEach(p=>ctx.lineTo(p.x,p.y));
      ctx.lineTo(pts[pts.length-1].x,H-pad);ctx.closePath();ctx.fill();
    });
  },[datasets]);
  return <canvas ref={canvasRef} width={500} height={height} style={{width:"100%",height}}/>;
};

const DonutChart = ({data,colors,total,label}) => {
  const canvasRef=useRef(null);
  useEffect(()=>{
    const canvas=canvasRef.current;if(!canvas)return;
    const ctx=canvas.getContext("2d");
    const size=canvas.width,cx=size/2,cy=size/2,R=size*0.42,r=size*0.28;
    ctx.clearRect(0,0,size,size);
    if (!data || data.length === 0) return;
    let angle=-Math.PI/2;
    const sum=data.reduce((a,b)=>a+b,0) || 1;
    data.forEach((v,i)=>{
      const slice=(v/sum)*Math.PI*2;
      ctx.beginPath();ctx.moveTo(cx,cy);
      ctx.arc(cx,cy,R,angle,angle+slice);
      ctx.closePath();ctx.fillStyle=colors[i];ctx.fill();
      ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);
      ctx.fillStyle="#0d1117";ctx.fill();
      angle+=slice;
    });
    ctx.fillStyle="#e8edf5";ctx.font="bold 18px Outfit";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(total,cx,cy-8);
    ctx.fillStyle="#8899aa";ctx.font="10px Outfit";
    ctx.fillText(label,cx,cy+10);
  },[data]);
  return <canvas ref={canvasRef} width={120} height={120}/>;
};

// ─── Modal overlay for creating Incident ──────────────────────────────────
const CreateIncidentModal = ({ onClose, addToast, reloadData }) => {
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState("High");
  const [assignee, setAssignee] = useState("Alex Chen");
  const [score, setScore] = useState(70);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    try {
      await axios.post("/api/incidents", {
        title,
        severity,
        assignee,
        score: Number(score)
      });
      addToast("Incident Created", "New incident successfully filed in database.", "success");
      reloadData();
      onClose();
    } catch (err) {
      addToast("Error", "Failed to create incident.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{position:"fixed",top:0,left:0,right:0,bottom:0,background:"rgba(0,0,0,0.6)",backdropFilter:"blur(4px)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:9999}}>
      <div style={{background:"var(--bg1)",border:"1px solid var(--border)",borderRadius:12,padding:24,width:420,boxShadow:"0 10px 40px #000000aa"}}>
        <h2 style={{fontSize:16,fontWeight:700,marginBottom:16,color:"var(--accent)"}}>Create Incident</h2>
        <form onSubmit={handleSubmit} style={{display:"flex",flexDirection:"column",gap:12}}>
          <div>
            <div style={{fontSize:11,color:"var(--text2)",marginBottom:4}}>Incident Title</div>
            <input value={title} onChange={e=>setTitle(e.target.value)} required placeholder="e.g. Host-based remote code execution detected"
              style={{width:"100%",padding:"8px 12px",borderRadius:8,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:13,outline:"none"}}/>
          </div>
          <div>
            <div style={{fontSize:11,color:"var(--text2)",marginBottom:4}}>Severity</div>
            <select value={severity} onChange={e=>setSeverity(e.target.value)}
              style={{width:"100%",padding:"8px 12px",borderRadius:8,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:13,outline:"none"}}>
              {SEVERITIES.map(s=><option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <div style={{fontSize:11,color:"var(--text2)",marginBottom:4}}>Assignee</div>
            <select value={assignee} onChange={e=>setAssignee(e.target.value)}
              style={{width:"100%",padding:"8px 12px",borderRadius:8,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:13,outline:"none"}}>
              {["Alex Chen","Sarah Kim","Marcus Reid","Tom Novak","Unassigned"].map(u=><option key={u}>{u}</option>)}
            </select>
          </div>
          <div>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"var(--text2)",marginBottom:4}}>
              <span>Risk Score</span><span>{score}/100</span>
            </div>
            <input type="range" min="10" max="100" value={score} onChange={e=>setScore(e.target.value)} style={{width:"100%"}}/>
          </div>
          <div style={{display:"flex",gap:8,marginTop:12,justifyContent:"flex-end"}}>
            <button type="button" onClick={onClose}
              style={{padding:"8px 14px",borderRadius:7,border:"1px solid var(--border)",background:"transparent",color:"var(--text2)",cursor:"pointer",fontSize:12}}>Cancel</button>
            <button type="submit" disabled={loading}
              style={{padding:"8px 16px",borderRadius:7,border:"none",background:"var(--accent)",color:"var(--bg0)",cursor:"pointer",fontSize:12,fontWeight:600}}>
              {loading ? "Filing..." : "File Incident"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Login & Signup Overlay Screen ──────────────────────────────────────────
const AuthScreen = ({ setUser, addToast }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    
    const endpoint = isLogin ? "/api/auth/login" : "/api/auth/signup";
    const payload = isLogin ? { email, password } : { name, email, password };
    
    // Console debugging for request initiation (masking raw passwords for production security compliance)
    console.log(`[Auth Debug] Initiating request to ${endpoint}`, {
      email,
      name: !isLogin ? name : undefined,
      password: "[MASKED]"
    });

    try {
      const res = await axios.post(endpoint, payload);
      const jwtToken = res.data.access_token;
      
      console.log("[Auth Debug] Auth response received successfully.", {
        token_type: res.data.token_type,
        has_token: !!jwtToken
      });

      // Save token in storage and configure Axios
      localStorage.setItem("token", jwtToken);
      axios.defaults.headers.common["Authorization"] = `Bearer ${jwtToken}`;
      
      // Fetch user profiles details
      console.log("[Auth Debug] Fetching operator profile details via /api/auth/me");
      const userRes = await axios.get("/api/auth/me");
      
      console.log("[Auth Debug] Operator profile loaded successfully:", userRes.data);
      
      // Redirect successfully after signup/login by resetting hash URL path to dashboard root
      window.location.hash = "#/";
      
      setUser(userRes.data);
      addToast("Authentication Success", `Logged in as ${userRes.data.name}`, "success");
    } catch (err) {
      console.error("[Auth Debug] Authentication failed:", err);
      
      // Extract detailed and user-friendly error message safely from FastAPI backend response
      let errMsg = "Authentication request failed. Please check credentials.";
      if (err.response && err.response.data) {
        const detail = err.response.data.detail;
        if (typeof detail === "string") {
          errMsg = detail;
        } else if (Array.isArray(detail)) {
          // Robustly format FastAPI list of validation dicts to prevent React crashes
          errMsg = detail.map(d => `${d.loc.slice(1).join(".") || d.loc.join(".")}: ${d.msg}`).join(", ");
        } else if (err.response.data.message) {
          errMsg = err.response.data.message;
        }
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{display:"flex",height:"100vh",width:"100vw",alignItems:"center",justifyContent:"center",background:"var(--bg0)",overflow:"hidden"}}>
      {/* Background gradients mimicking SOC neon vibes */}
      <div style={{position:"absolute",width:600,height:600,borderRadius:"50%",background:"radial-gradient(circle,rgba(0,212,255,0.08) 0%,transparent 70%)",top:"10%",left:"15%",zIndex:0}}/>
      <div style={{position:"absolute",width:600,height:600,borderRadius:"50%",background:"radial-gradient(circle,rgba(123,79,255,0.06) 0%,transparent 70%)",bottom:"10%",right:"15%",zIndex:0}}/>
      
      <Card glow={isLogin ? "#00d4ff" : "#7b4fff"} style={{width:380,padding:"32px 28px",position:"relative",zIndex:10,backdropFilter:"blur(12px)"}}>
        <div style={{textAlign:"center",marginBottom:24}}>
          <div style={{width:42,height:42,borderRadius:10,background:"linear-gradient(135deg,#00d4ff,#7b4fff)",display:"inline-flex",alignItems:"center",justifyContent:"center",fontSize:18,fontWeight:800,color:"#fff",marginBottom:12}}>S</div>
          <h1 style={{fontSize:18,fontWeight:700,color:"var(--text1)"}}>{isLogin ? "SentrySOC AI Console" : "Create Security Operator Account"}</h1>
          <p style={{fontSize:11,color:"var(--text2)",marginTop:4}}>Cybersecurity AI Copilot and Operations Dashboard</p>
        </div>

        {error && (
          <div style={{padding:"8px 12px",borderRadius:8,background:"rgba(255,59,92,0.1)",border:"1px solid rgba(255,59,92,0.25)",color:"var(--danger)",fontSize:12,marginBottom:16,lineHeight:1.4}}>
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{display:"flex",flexDirection:"column",gap:14}}>
          {!isLogin && (
            <div>
              <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>FULL NAME</div>
              <input value={name} onChange={e=>setName(e.target.value)} required placeholder="e.g. Alex Chen"
                style={{width:"100%",padding:"9px 12px",borderRadius:8,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:13,outline:"none"}}/>
            </div>
          )}
          <div>
            <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>EMAIL ADDRESS</div>
            <input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="operator@corp.com"
              style={{width:"100%",padding:"9px 12px",borderRadius:8,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:13,outline:"none"}}/>
          </div>
          <div>
            <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>PASSWORD</div>
            <input type="password" value={password} onChange={e=>setPassword(e.target.value)} required placeholder="••••••••"
              style={{width:"100%",padding:"9px 12px",borderRadius:8,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:13,outline:"none"}}/>
          </div>
          <button type="submit" disabled={loading}
            style={{width:"100%",padding:"10px",borderRadius:8,border:"none",background:"linear-gradient(135deg,#00d4ff,#7b4fff)",color:"#fff",cursor:"pointer",fontWeight:600,fontSize:13,marginTop:8,transition:"all .2s"}}>
            {loading ? "Authenticating..." : isLogin ? "Access Dashboard" : "Register Account"}
          </button>
        </form>

        <div style={{textAlign:"center",marginTop:20,fontSize:12,color:"var(--text2)"}}>
          {isLogin ? "New to the platform?" : "Already have an account?"}{" "}
          <span onClick={()=>setIsLogin(!isLogin)} style={{color:"var(--accent)",cursor:"pointer",fontWeight:600}}>
            {isLogin ? "Sign up here" : "Sign in here"}
          </span>
        </div>
      </Card>
    </div>
  );
};

// ─── Pages ─────────────────────────────────────────────────────────────────
const Dashboard = ({data, addToast, setPrompt, reloadData, openIncidentModal}) => {
  const navigate = useNavigate();
  const {kpis, severity, topAttacks, hourlyVolume, trendData, weeklyThreats, alerts, incidents} = data;
  
  // Safe calculations based on polled data
  const feed = alerts.slice(0, 6);
  const sevCounts = SEVERITIES.map(s => severity?.[s] || 0);

  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <h1 style={{fontSize:20,fontWeight:700,letterSpacing:-.5}}>Security Operations Center</h1>
          <p style={{fontSize:12,color:"var(--text2)",marginTop:2}}>Real-time threat monitoring · {new Date().toLocaleString()}</p>
        </div>
        <div style={{display:"flex",gap:8}}>
          <button onClick={()=>addToast("Report","PDF report successfully compiled & downloaded.","success")}
            style={{padding:"7px 14px",borderRadius:7,border:"1px solid var(--border)",background:"transparent",
              color:"var(--text2)",cursor:"pointer",fontSize:12,fontWeight:500}}>⬇ Export PDF</button>
          <button onClick={openIncidentModal}
            style={{padding:"7px 14px",borderRadius:7,border:"1px solid var(--accent)44",
              background:"var(--accent)15",color:"var(--accent)",cursor:"pointer",fontSize:12,fontWeight:600}}>
            + New Incident
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12}}>
        <KpiCard label="EVENTS / HOUR" value={fmt(kpis?.events || 0)} delta={12} icon="⚡" color="#00d4ff" sub="↑ from baseline"/>
        <KpiCard label="ACTIVE THREATS" value={kpis?.threats || 0} delta={-8} icon="🎯" color="#ff3b5c"/>
        <KpiCard label="BLOCKED ATTACKS" value={fmt(kpis?.blocked || 0)} icon="🛡️" color="#00d4aa" sub="Last 24h"/>
        <KpiCard label="RISK SCORE" value={`${kpis?.score || 50}/100`} icon="◉" color={kpis?.score>70?"#ff3b5c":kpis?.score>50?"#ffd700":"#00d4aa"}/>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 320px",gap:16}}>
        {/* Trend Chart */}
        <Card style={{gridColumn:"span 2"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:600}}>Threat Activity Timeline</div>
            <div style={{display:"flex",gap:12,fontSize:11,color:"var(--text2)"}}>
              {[["Critical","#ff3b5c"],["High","#ff8c00"],["Medium","#ffd700"]].map(([l,c])=>(
                <span key={l} style={{display:"flex",alignItems:"center",gap:4}}>
                  <span style={{width:20,height:2,background:c,display:"inline-block"}}/>
                  {l}
                </span>
              ))}
            </div>
          </div>
          {trendData && trendData.critical && (
            <LineChart height={130} datasets={[
              {data:trendData.critical,color:"#ff3b5c"},
              {data:trendData.high,color:"#ff8c00"},
              {data:trendData.medium,color:"#ffd700"},
            ]} labels={trendData.labels}/>
          )}
          <div style={{display:"flex",justifyContent:"space-between",marginTop:4}}>
            {(trendData?.labels || []).map(l=><span key={l} style={{fontSize:10,color:"var(--text3)"}}>{l}</span>)}
          </div>
        </Card>

        {/* Severity Donut */}
        <Card>
          <div style={{fontSize:13,fontWeight:600,marginBottom:12}}>Severity Breakdown</div>
          <div style={{display:"flex",justifyContent:"center",marginBottom:12}}>
            {severity && <DonutChart data={sevCounts} colors={["#ff3b5c","#ff8c00","#ffd700","#00d4aa"]} total={alerts.length} label="Alerts"/>}
          </div>
          {SEVERITIES.map((s,i)=>(
            <div key={s} style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
              <span style={{display:"flex",alignItems:"center",gap:6,fontSize:12}}>
                <span style={{width:8,height:8,borderRadius:2,background:SEV_COLORS[s]}}/>
                {s}
              </span>
              <span style={{fontSize:12,fontWeight:600,color:SEV_COLORS[s]}}>{sevCounts[i]}</span>
            </div>
          ))}
        </Card>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
        {/* Live Feed */}
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:600}}>Live Threat Feed</div>
            <div style={{display:"flex",alignItems:"center",gap:6,fontSize:11,color:"var(--success)"}}>
              <Pulse active/> Live
            </div>
          </div>
          {feed.map((a,i)=>(
            <div key={a.id+i} style={{
              display:"flex",alignItems:"flex-start",gap:10,
              padding:"8px 0",borderBottom:"1px solid var(--border)",
              animation: i===0 ? "fadeIn .4s ease" : "none",
            }}>
              <div style={{width:32,height:32,borderRadius:8,background:SEV_BG[a.severity],
                display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,fontSize:14}}>
                {a.severity==="Critical"?"🔴":a.severity==="High"?"🟠":a.severity==="Medium"?"🟡":"🟢"}
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,fontWeight:600,marginBottom:1}}>{a.type}</div>
                <div style={{fontSize:11,color:"var(--text2)"}}>{a.source} → {a.target}</div>
                <div style={{fontSize:10,color:"var(--text3)",marginTop:2}}>
                  {a.mitre} · {a.country} · {new Date(a.time).toLocaleTimeString()}
                </div>
              </div>
              <SevBadge sev={a.severity} small/>
            </div>
          ))}
        </Card>

        {/* Top Attack Types + Active Incidents */}
        <div style={{display:"flex",flexDirection:"column",gap:16}}>
          <Card style={{flex:1}}>
            <div style={{fontSize:13,fontWeight:600,marginBottom:12}}>Top Attack Vectors</div>
            {(topAttacks || []).map(({name,count})=>(
              <div key={name} style={{marginBottom:10}}>
                <ProgressBar label={name} value={Math.round((count/alerts.length)*100)} color="#00d4ff"/>
              </div>
            ))}
          </Card>
          <Card style={{flex:1}}>
            <div style={{fontSize:13,fontWeight:600,marginBottom:12}}>Active Incidents</div>
            {incidents.filter(i=>i.status!=="Resolved").slice(0,4).map(inc=>(
              <div key={inc.id} style={{display:"flex",justifyContent:"space-between",
                alignItems:"center",padding:"7px 0",borderBottom:"1px solid var(--border)"}}>
                <div>
                  <div style={{fontSize:12,fontWeight:600}}>{inc.id}</div>
                  <div style={{fontSize:11,color:"var(--text2)"}}>{inc.title.slice(0,36)}…</div>
                </div>
                <div style={{display:"flex",gap:6,flexShrink:0}}>
                  <SevBadge sev={inc.severity} small/>
                  <StatusBadge status={inc.status}/>
                </div>
              </div>
            ))}
          </Card>
        </div>
      </div>

      {/* MITRE ATT&CK */}
      <Card>
        <div style={{fontSize:13,fontWeight:600,marginBottom:12}}>MITRE ATT&CK Coverage</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
          {MITRE.map(t=>{
            const cnt=alerts.filter(a=>a.mitre===t).length;
            const maxVal = Math.max(...MITRE.map(m=>alerts.filter(a=>a.mitre===m).length)) || 1;
            const intensity=cnt/maxVal;
            return <div key={t} style={{
              padding:"6px 12px",borderRadius:6,fontSize:11,fontWeight:600,
              background:`rgba(0,212,255,${0.05+intensity*0.25})`,
              border:`1px solid rgba(0,212,255,${0.1+intensity*0.3})`,
              color:`rgba(0,212,255,${0.5+intensity*0.5})`,
            }}>{t} <span style={{opacity:.6}}>({cnt})</span></div>;
          })}
        </div>
      </Card>
    </div>
  );
};

const AlertsPage = ({data, addToast, setPrompt, reloadData}) => {
  const navigate = useNavigate();
  const {alerts} = data;
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState(null);
  const filtered = alerts.filter(a=>filter==="All"||a.severity===filter);
  const sorted = [...filtered];

  const handleEscalate = async (alertId) => {
    try {
      await axios.put(`/api/alerts/${alertId}`, { status: "Escalated" });
      addToast("Escalated", `Alert ${alertId} escalated to high tier.`, "warn");
      reloadData();
      setSelected(p=>p? {...p, status: "Escalated"} : null);
    } catch(err) {
      addToast("Error", "Could not escalate alert.", "error");
    }
  };

  const handleResolve = async (alertId) => {
    try {
      await axios.put(`/api/alerts/${alertId}`, { status: "Resolved" });
      addToast("Resolved", `Alert ${alertId} marked as safe.`, "success");
      reloadData();
      setSelected(p=>p? {...p, status: "Resolved"} : null);
    } catch(err) {
      addToast("Error", "Could not resolve alert.", "error");
    }
  };

  const handleAskAI = (alertItem) => {
    const customPrompt = `Explain this alert details, give its indicators and mitigation guidelines:\nAlert ID: ${alertItem.id}\nAttack Type: ${alertItem.type}\nSeverity: ${alertItem.severity}\nSource: ${alertItem.source}\nTarget Asset: ${alertItem.target}\nMITRE: ${alertItem.mitre}`;
    setPrompt(customPrompt);
    navigate("/copilot");
  };

  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <h1 style={{fontSize:20,fontWeight:700}}>Alert Queue</h1>
          <p style={{fontSize:12,color:"var(--text2)"}}>{sorted.length} alerts · Live-Polled DB</p>
        </div>
        <div style={{display:"flex",gap:8}}>
          {["All",...SEVERITIES].map(f=>(
            <button key={f} onClick={()=>setFilter(f)}
              style={{padding:"5px 12px",borderRadius:20,border:`1px solid ${filter===f?(SEV_COLORS[f]||"var(--accent)"):"var(--border)"}`,
                background:filter===f?(SEV_COLORS[f]||"var(--accent)")+"20":"transparent",
                color:filter===f?(SEV_COLORS[f]||"var(--accent)"):"var(--text2)",
                cursor:"pointer",fontSize:12,fontWeight:filter===f?600:400}}>
              {f}
            </button>
          ))}
        </div>
      </div>
      <Card style={{padding:0,overflow:"hidden"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
          <thead>
            <tr style={{borderBottom:"1px solid var(--border)",background:"var(--bg2)"}}>
              {["Alert ID","Type","Severity","Source IP","Target","Country","MITRE","Time","Status"].map(h=>(
                <th key={h} style={{padding:"10px 14px",textAlign:"left",color:"var(--text3)",fontWeight:600,letterSpacing:.5,fontSize:11,whiteSpace:"nowrap"}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0,30).map((a,i)=>(
              <tr key={a.id+i} onClick={()=>setSelected(selected?.id===a.id?null:a)}
                style={{
                  borderBottom:"1px solid var(--border)",cursor:"pointer",
                  background:selected?.id===a.id?"var(--bg3)":"transparent",
                  transition:"background .1s"
                }}
                onMouseEnter={e=>{ if(selected?.id!==a.id) e.currentTarget.style.background="var(--bg2)"; }}
                onMouseLeave={e=>{ if(selected?.id!==a.id) e.currentTarget.style.background="transparent"; }}>
                <td style={{padding:"9px 14px",fontFamily:"monospace",color:"var(--accent)",fontSize:11}}>{a.id}</td>
                <td style={{padding:"9px 14px",fontWeight:500}}>{a.type}</td>
                <td style={{padding:"9px 14px"}}><SevBadge sev={a.severity} small/></td>
                <td style={{padding:"9px 14px",fontFamily:"monospace",color:"var(--text2)",fontSize:11}}>{a.source}</td>
                <td style={{padding:"9px 14px",color:"var(--text2)"}}>{a.target}</td>
                <td style={{padding:"9px 14px",color:"var(--text2)"}}>{a.country}</td>
                <td style={{padding:"9px 14px",fontFamily:"monospace",fontSize:11,color:"var(--warn)"}}>{a.mitre}</td>
                <td style={{padding:"9px 14px",color:"var(--text3)",fontSize:11}}>{new Date(a.time).toLocaleTimeString()}</td>
                <td style={{padding:"9px 14px"}}><StatusBadge status={a.status}/></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {selected && (
        <Card glow="#00d4ff">
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:700,color:"var(--accent)"}}>Alert Detail: {selected.id}</div>
            <button onClick={()=>setSelected(null)} style={{background:"transparent",border:"none",color:"var(--text3)",cursor:"pointer"}}>✕</button>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:16}}>
            {[["Type",selected.type],["Severity",selected.severity],["Source IP",selected.source],
              ["Target",selected.target],["Country",selected.country],["MITRE",selected.mitre],
              ["Hit Count",selected.count],["Status",selected.status]].map(([k,v])=>(
              <div key={k}>
                <div style={{fontSize:10,color:"var(--text3)",marginBottom:3,fontWeight:600,letterSpacing:.5}}>{k}</div>
                <div style={{fontSize:13,fontWeight:500}}>{v}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:14,display:"flex",gap:8}}>
            <button onClick={()=>handleEscalate(selected.id)}
              style={{padding:"6px 14px",borderRadius:7,border:"1px solid var(--warn)44",background:"var(--warn)15",
                color:"var(--warn)",cursor:"pointer",fontSize:12,fontWeight:600}}>
              ⬆ Escalate
            </button>
            <button onClick={()=>handleResolve(selected.id)}
              style={{padding:"6px 14px",borderRadius:7,border:"1px solid var(--success)44",background:"var(--success)15",
                color:"var(--success)",cursor:"pointer",fontSize:12,fontWeight:600}}>
              ✓ Resolve
            </button>
            <button onClick={()=>handleAskAI(selected)}
              style={{padding:"6px 14px",borderRadius:7,border:"1px solid var(--accent2)44",background:"var(--accent2)15",
                color:"var(--accent2)",cursor:"pointer",fontSize:12,fontWeight:600}}>
              ✦ Ask AI
            </button>
          </div>
        </Card>
      )}
    </div>
  );
};

const IncidentsPage = ({data, addToast, reloadData, openIncidentModal}) => {
  const {incidents} = data;
  const [filter, setFilter] = useState("All");
  const filtered = incidents.filter(i=>filter==="All"||i.status===filter);
  const statuses = ["All","Open","Investigating","Contained","Resolved"];
  
  const handleAssign = async (incidentId, val) => {
    try {
      await axios.put(`/api/incidents/${incidentId}`, { assignee: val });
      addToast("Assignee Updated", `Assigned to ${val}`, "success");
      reloadData();
    } catch(err) {
      addToast("Error", "Could not assign analyst.", "error");
    }
  };

  const handleStatusChange = async (incidentId, val) => {
    try {
      await axios.put(`/api/incidents/${incidentId}`, { status: val });
      addToast("Status Updated", `Incident status is now ${val}`, "success");
      reloadData();
    } catch(err) {
      addToast("Error", "Could not modify status.", "error");
    }
  };

  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div><h1 style={{fontSize:20,fontWeight:700}}>Incident Management</h1>
          <p style={{fontSize:12,color:"var(--text2)"}}>{incidents.filter(i=>i.status!=="Resolved").length} active incidents</p>
        </div>
        <button onClick={openIncidentModal}
          style={{padding:"7px 14px",borderRadius:7,border:"1px solid var(--accent)44",
            background:"var(--accent)15",color:"var(--accent)",cursor:"pointer",fontSize:12,fontWeight:600}}>
          + Create Incident
        </button>
      </div>
      <div style={{display:"flex",gap:8}}>
        {statuses.map(s=>(
          <button key={s} onClick={()=>setFilter(s)}
            style={{padding:"5px 12px",borderRadius:20,border:`1px solid ${filter===s?"var(--accent)":"var(--border)"}`,
              background:filter===s?"var(--accent)20":"transparent",
              color:filter===s?"var(--accent)":"var(--text2)",
              cursor:"pointer",fontSize:12,fontWeight:filter===s?600:400}}>
            {s}
          </button>
        ))}
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(320px,1fr))",gap:12}}>
        {filtered.map(inc=>(
          <Card key={inc.id} style={{cursor:"pointer",transition:"border-color .2s"}}
            onMouseEnter={e=>e.currentTarget.style.borderColor="var(--accent)44"}
            onMouseLeave={e=>e.currentTarget.style.borderColor="var(--border)"}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
              <span style={{fontFamily:"monospace",fontSize:11,color:"var(--accent)",fontWeight:700}}>{inc.id}</span>
              <div style={{display:"flex",gap:6}}>
                <SevBadge sev={inc.severity} small/>
                <StatusBadge status={inc.status}/>
              </div>
            </div>
            <div style={{fontSize:13,fontWeight:600,marginBottom:6}}>{inc.title}</div>
            
            {/* Assignment & State Selector drop fields */}
            <div style={{display:"flex",gap:8,marginBottom:12}}>
              <div style={{flex:1}}>
                <div style={{fontSize:10,color:"var(--text3)",marginBottom:2}}>Assignee</div>
                <select value={inc.assignee} onChange={e=>handleAssign(inc.id, e.target.value)}
                  style={{width:"100%",padding:"4px 8px",borderRadius:5,background:"var(--bg2)",border:"1px solid var(--border)",color:"var(--text1)",fontSize:11,outline:"none"}}>
                  {["Alex Chen","Sarah Kim","Marcus Reid","Tom Novak","Unassigned"].map(u=><option key={u}>{u}</option>)}
                </select>
              </div>
              <div style={{flex:1}}>
                <div style={{fontSize:10,color:"var(--text3)",marginBottom:2}}>Set State</div>
                <select value={inc.status} onChange={e=>handleStatusChange(inc.id, e.target.value)}
                  style={{width:"100%",padding:"4px 8px",borderRadius:5,background:"var(--bg2)",border:"1px solid var(--border)",color:"var(--text1)",fontSize:11,outline:"none"}}>
                  {["Open","Investigating","Contained","Resolved"].map(s=><option key={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:10}}>
              {[["Alerts Affected",inc.alerts],
                ["Created On",new Date(inc.created).toLocaleDateString()],
                ["Last Action",new Date(inc.updated).toLocaleTimeString()]].map(([k,v])=>(
                <div key={k}>
                  <div style={{fontSize:10,color:"var(--text3)",marginBottom:1}}>{k}</div>
                  <div style={{fontSize:12,fontWeight:500}}>{v}</div>
                </div>
              ))}
            </div>
            <div>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:"var(--text3)",marginBottom:3}}>
                <span>Risk Score</span><span style={{color:inc.score>70?"var(--danger)":inc.score>50?"var(--warn)":"var(--success)"}}>{inc.score}/100</span>
              </div>
              <div style={{height:4,borderRadius:2,background:"var(--bg2)"}}>
                <div style={{height:"100%",borderRadius:2,width:`${inc.score}%`,
                  background:inc.score>70?"var(--danger)":inc.score>50?"var(--warn)":"var(--success)"}}/>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

const ThreatIntel = ({data}) => {
  const {alerts} = data;
  const topIPs = [...new Set(alerts.map(a=>a.source))].slice(0,8).map(ip=>({
    ip, count: alerts.filter(a=>a.source===ip).length,
    country: alerts.find(a=>a.source===ip)?.country || "Unknown",
    sev: alerts.find(a=>a.source===ip)?.severity || "Medium",
  })).sort((a,b)=>b.count-a.count);

  const countryData = COUNTRIES.map(c=>({
    country:c, count:alerts.filter(a=>a.country===c).length
  })).sort((a,b)=>b.count-a.count).slice(0,8);

  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div><h1 style={{fontSize:20,fontWeight:700}}>Threat Intelligence</h1>
        <p style={{fontSize:12,color:"var(--text2)"}}>IOC analysis · Attribution · TTP mapping</p>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
        <Card>
          <div style={{fontSize:13,fontWeight:600,marginBottom:14}}>Top Threat Sources (IOCs)</div>
          {topIPs.map(({ip,count,country,sev})=>(
            <div key={ip} style={{display:"flex",justifyContent:"space-between",alignItems:"center",
              padding:"8px 0",borderBottom:"1px solid var(--border)"}}>
              <div>
                <div style={{fontFamily:"monospace",fontSize:12,color:"var(--accent)"}}>{ip}</div>
                <div style={{fontSize:11,color:"var(--text2)"}}>{country} · {count} events</div>
              </div>
              <SevBadge sev={sev} small/>
            </div>
          ))}
        </Card>
        <Card>
          <div style={{fontSize:13,fontWeight:600,marginBottom:14}}>Attack Origin by Country</div>
          {countryData.map(({country,count})=>{
            const max=countryData[0]?.count || 1;
            return (
              <div key={country} style={{marginBottom:8}}>
                <ProgressBar label={country} value={Math.round((count/max)*100)} color="#7b4fff"/>
              </div>
            );
          })}
        </Card>
      </div>
      <Card>
        <div style={{fontSize:13,fontWeight:600,marginBottom:14}}>MITRE ATT&CK Matrix</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:10}}>
          {[
            {tactic:"Reconnaissance",id:"TA0043",techniques:["T1595","T1592","T1589"],active:2},
            {tactic:"Initial Access",id:"TA0001",techniques:["T1190","T1566","T1078"],active:5},
            {tactic:"Execution",id:"TA0002",techniques:["T1059","T1053","T1203"],active:3},
            {tactic:"Persistence",id:"TA0003",techniques:["T1078","T1098","T1136"],active:4},
            {tactic:"Privilege Esc.",id:"TA0004",techniques:["T1055","T1134","T1068"],active:2},
            {tactic:"Defense Evasion",id:"TA0005",techniques:["T1027","T1055","T1070"],active:6},
            {tactic:"Collection",id:"TA0009",techniques:["T1005","T1039","T1025"],active:1},
            {tactic:"Exfiltration",id:"TA0010",techniques:["T1041","T1048","T1052"],active:3},
          ].map(({tactic,id,techniques,active})=>(
            <div key={id} style={{background:"var(--bg2)",borderRadius:8,padding:"10px 12px",
              border:`1px solid ${active>4?"var(--danger)":active>2?"var(--warn)":"var(--border)"}44`}}>
              <div style={{fontSize:10,color:"var(--text3)",marginBottom:2}}>{id}</div>
              <div style={{fontSize:12,fontWeight:600,marginBottom:6}}>{tactic}</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:4,marginBottom:6}}>
                {techniques.map(t=><span key={t} style={{fontSize:10,padding:"1px 6px",borderRadius:4,
                  background:"var(--bg3)",color:"var(--text2)",fontFamily:"monospace"}}>{t}</span>)}
              </div>
              <div style={{fontSize:11,color:active>4?"var(--danger)":active>2?"var(--warn)":"var(--success)"}}>
                {active} active detections
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

// ─── AI Copilot ────────────────────────────────────────────────────────────
const AICopilot = ({user, initialPrompt, clearInitialPrompt, addToast}) => {
  const [messages, setMessages] = useState([
    {role:"assistant",content:"Hello! I'm SentrySOC AI — your security operations copilot. I can help you analyze alerts, explain attack patterns, generate detection rules, and recommend remediation steps. What do you need?"}
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  const QUICK = [
    "Explain a SQL injection attack and how to detect it",
    "Generate a Sigma rule for detecting lateral movement",
    "What does MITRE T1059 mean? How do I hunt for it?",
    "Summarize best practices for incident response",
    "Analyze: Failed login from 192.168.1.100, 450 attempts in 5 minutes",
  ];

  const sendMsg = async (text) => {
    if(!text.trim()||loading) return;
    const userMsg = {role:"user",content:text};
    setMessages(prev=>[...prev,userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await axios.post("/api/copilot/chat", {
        messages: [...messages, userMsg].map(m=>({role:m.role, content:m.content}))
      });
      setMessages(prev=>[...prev,{role:"assistant",content:res.data.content}]);
    } catch(e) {
      setMessages(prev=>[...prev,{role:"assistant",content:"⚠️ Connection error. Could not query Claude API proxy on backend."}]);
    }
    setLoading(false);
  };

  // Populate prompt from Alert detail trigger
  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      clearInitialPrompt();
    }
  }, [initialPrompt]);

  useEffect(()=>{ bottomRef.current?.scrollIntoView({behavior:"smooth"}); },[messages]);

  const renderContent = (text) => {
    const lines = text.split('\n');
    return lines.map((line,i)=>{
      if(line.startsWith('###')) return <div key={i} style={{fontSize:12,fontWeight:700,color:"var(--accent)",marginTop:10,marginBottom:4,letterSpacing:.5}}>{line.replace(/###/g,'').trim()}</div>;
      if(line.startsWith('##')) return <div key={i} style={{fontSize:13,fontWeight:700,color:"var(--accent)",marginTop:12,marginBottom:6}}>{line.replace(/##/g,'').trim()}</div>;
      if(line.startsWith('#')) return <div key={i} style={{fontSize:14,fontWeight:700,color:"var(--accent2)",marginTop:12,marginBottom:6}}>{line.replace(/#/g,'').trim()}</div>;
      if(line.startsWith('- ') || line.startsWith('* ')) return <div key={i} style={{fontSize:13,color:"var(--text1)",marginBottom:3,paddingLeft:12}}>• {line.slice(2)}</div>;
      if(line.startsWith('```')) return <div key={i} style={{height:2}}/>;
      if(line.trim()==='') return <div key={i} style={{height:6}}/>;
      const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
      return <div key={i} style={{fontSize:13,color:"var(--text1)",lineHeight:1.6,marginBottom:2}}>
        {parts.map((p,j)=>{
          if(p.startsWith('`')&&p.endsWith('`')) return <code key={j} style={{background:"var(--bg3)",padding:"1px 5px",borderRadius:4,fontFamily:"monospace",fontSize:11,color:"var(--accent)"}}>{p.slice(1,-1)}</code>;
          if(p.startsWith('**')&&p.endsWith('**')) return <strong key={j} style={{fontWeight:600,color:"var(--text1)"}}>{p.slice(2,-2)}</strong>;
          return p;
        })}
      </div>;
    });
  };

  return (
    <div style={{padding:"20px",height:"calc(100vh - 56px)",display:"flex",flexDirection:"column",gap:12}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <h1 style={{fontSize:20,fontWeight:700,display:"flex",alignItems:"center",gap:8}}>
            <span style={{background:"linear-gradient(135deg,#00d4ff,#7b4fff)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>✦ AI Security Copilot</span>
          </h1>
          <p style={{fontSize:12,color:"var(--text2)"}}>Powered by Claude · Context-aware SOC intelligence</p>
        </div>
        <button onClick={()=>setMessages([{role:"assistant",content:"Session cleared. How can I help you?"}])}
          style={{padding:"6px 12px",borderRadius:7,border:"1px solid var(--border)",background:"transparent",
            color:"var(--text2)",cursor:"pointer",fontSize:12}}>Clear Session</button>
      </div>

      {/* Quick prompts */}
      <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
        {QUICK.map((q,i)=>(
          <button key={i} onClick={()=>sendMsg(q)}
            style={{padding:"5px 10px",borderRadius:20,border:"1px solid var(--border2)",
              background:"var(--bg2)",color:"var(--text2)",cursor:"pointer",fontSize:11,
              transition:"all .15s",whiteSpace:"nowrap"}}
            onMouseEnter={e=>{e.target.style.borderColor="var(--accent)";e.target.style.color="var(--accent)"}}
            onMouseLeave={e=>{e.target.style.borderColor="var(--border2)";e.target.style.color="var(--text2)"}}>
            {q.slice(0,40)}{q.length>40?"…":""}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div style={{flex:1,overflowY:"auto",background:"var(--bg1)",borderRadius:10,
        border:"1px solid var(--border)",padding:"16px"}}>
        {messages.map((m,i)=>(
          <div key={i} style={{
            display:"flex",gap:10,marginBottom:14,
            flexDirection: m.role==="user" ? "row-reverse" : "row",
          }}>
            <div style={{
              width:30,height:30,borderRadius:8,flexShrink:0,
              background: m.role==="user" ? "linear-gradient(135deg,#00d4ff,#7b4fff)" : "linear-gradient(135deg,#7b4fff,#ff3b5c)",
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:700,
            }}>
              {m.role==="user" ? user?.avatar : "✦"}
            </div>
            <div style={{
              maxWidth:"80%",padding:"10px 14px",borderRadius:10,
              background: m.role==="user" ? "var(--bg3)" : "var(--bg2)",
              border:"1px solid var(--border)",
            }}>
              {m.role==="assistant" ? renderContent(m.content) :
                <div style={{fontSize:13,color:"var(--text1)"}}>{m.content}</div>}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{display:"flex",gap:10,marginBottom:14}}>
            <div style={{width:30,height:30,borderRadius:8,background:"linear-gradient(135deg,#7b4fff,#ff3b5c)",
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:12}}>✦</div>
            <div style={{padding:"10px 14px",borderRadius:10,background:"var(--bg2)",border:"1px solid var(--border)"}}>
              <div style={{display:"flex",gap:4,alignItems:"center"}}>
                {[0,1,2].map(j=><span key={j} style={{
                  width:6,height:6,borderRadius:"50%",background:"var(--accent)",
                  animation:`pulse ${1+j*.2}s infinite`,opacity:.7
                }}/>)}
                <span style={{fontSize:12,color:"var(--text2)",marginLeft:4}}>Analyzing...</span>
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef}/>
      </div>

      {/* Input */}
      <div style={{display:"flex",gap:8}}>
        <div style={{flex:1,display:"flex",alignItems:"center",gap:8,
          background:"var(--bg1)",border:"1px solid var(--border2)",borderRadius:10,padding:"8px 14px"}}>
          <input value={input} onChange={e=>setInput(e.target.value)}
            onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&sendMsg(input)}
            placeholder="Ask about threats, request detection rules, analyze logs..."
            style={{border:"none",background:"transparent",color:"var(--text1)",fontSize:13,
              outline:"none",flex:1,resize:"none"}}/>
          <span style={{fontSize:11,color:"var(--text3)"}}>Enter ↵</span>
        </div>
        <button onClick={()=>sendMsg(input)} disabled={loading||!input.trim()}
          style={{
            padding:"10px 20px",borderRadius:10,border:"none",cursor:"pointer",fontSize:13,fontWeight:600,
            background: loading||!input.trim() ? "var(--bg3)" : "linear-gradient(135deg,#00d4ff,#7b4fff)",
            color: loading||!input.trim() ? "var(--text3)" : "#fff",
            transition:"all .2s",
          }}>
          Send
        </button>
      </div>
    </div>
  );
};

// ─── File Analyzer ─────────────────────────────────────────────────────────
const FileAnalyzer = ({addToast}) => {
  const [file, setFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [dragging, setDragging] = useState(false);

  const analyze = async (f) => {
    if(!f) return;
    setFile(f);
    setAnalyzing(true);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", f);

      const res = await axios.post("/api/analyzer/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setResult(res.data);
      addToast("Analysis Complete", `${f.name} analyzed successfully.`, res.data.riskScore > 70 ? "error" : "success");
    } catch(e) {
      addToast("Error", "Malware assessment failed.", "error");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div><h1 style={{fontSize:20,fontWeight:700}}>File & Malware Analyzer</h1>
        <p style={{fontSize:12,color:"var(--text2)"}}>AI-powered static & behavioral analysis</p>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={e=>{e.preventDefault();setDragging(true)}}
        onDragLeave={()=>setDragging(false)}
        onDrop={e=>{e.preventDefault();setDragging(false);const f=e.dataTransfer.files[0];if(f)analyze(f);}}
        onClick={()=>document.getElementById("fileInput").click()}
        style={{
          border:`2px dashed ${dragging?"var(--accent)":"var(--border)"}`,
          borderRadius:12,padding:"40px",textAlign:"center",cursor:"pointer",
          background:dragging?"var(--accent)08":"var(--bg1)",
          transition:"all .2s",
        }}>
        <div style={{fontSize:32,marginBottom:8}}>📤</div>
        <div style={{fontSize:14,fontWeight:600,marginBottom:4}}>Drop file here or click to browse</div>
        <div style={{fontSize:12,color:"var(--text2)"}}>PDF, EXE, DLL, JS, ZIP, PCAP · Max 50MB</div>
        <input id="fileInput" type="file" style={{display:"none"}} onChange={e=>{if(e.target.files[0])analyze(e.target.files[0]);}}/>
      </div>

      {analyzing && (
        <Card>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            <div style={{width:40,height:40,borderRadius:8,background:"var(--accent)20",
              display:"flex",alignItems:"center",justifyContent:"center",animation:"pulse 1s infinite"}}>⚙</div>
            <div>
              <div style={{fontSize:13,fontWeight:600}}>Analyzing {file?.name}…</div>
              <div style={{fontSize:12,color:"var(--text2)"}}>Extracting IOCs · Entropy analysis · AI threat assessment</div>
            </div>
          </div>
          <div style={{height:4,borderRadius:2,background:"var(--bg2)",marginTop:12,overflow:"hidden"}}>
            <div style={{height:"100%",background:"linear-gradient(90deg,var(--accent),var(--accent2))",
              animation:"scanBar 1.5s infinite",borderRadius:2}}/>
          </div>
        </Card>
      )}

      {result && (
        <div style={{display:"grid",gridTemplateColumns:"1fr 2fr",gap:16}}>
          <div style={{display:"flex",flexDirection:"column",gap:12}}>
            <Card glow={result.riskScore>70?"#ff3b5c":result.riskScore>40?"#ffd700":"#00d4aa"}>
              <div style={{textAlign:"center"}}>
                <div style={{fontSize:11,color:"var(--text3)",marginBottom:8,letterSpacing:.5}}>RISK SCORE</div>
                <div style={{
                  fontSize:48,fontWeight:700,
                  color:result.riskScore>70?"var(--danger)":result.riskScore>40?"var(--warn)":"var(--success)"
                }}>{result.riskScore}</div>
                <div style={{fontSize:13,marginTop:4}}><SevBadge sev={result.riskLevel||"Medium"}/></div>
                <div style={{fontSize:12,color:"var(--text2)",marginTop:8}}>{result.threatCategory}</div>
              </div>
            </Card>
            <Card>
              <div style={{fontSize:12,fontWeight:600,marginBottom:8,color:"var(--text3)"}}>FILE INFO</div>
              {[["Name",file?.name],["Size",(file?.size/1024).toFixed(1)+"KB"],["Type",file?.type||"Unknown"]].map(([k,v])=>(
                <div key={k} style={{display:"flex",justifyContent:"space-between",marginBottom:6,fontSize:12}}>
                  <span style={{color:"var(--text2)"}}>{k}</span>
                  <span style={{fontWeight:500,maxWidth:140,overflow:"hidden",textOverflow:"ellipsis",textAlign:"right"}}>{v}</span>
                </div>
              ))}
            </Card>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:12}}>
            <Card>
              <div style={{fontSize:13,fontWeight:600,marginBottom:10}}>Summary</div>
              <p style={{fontSize:13,color:"var(--text2)",lineHeight:1.6}}>{result.summary}</p>
            </Card>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <Card>
                <div style={{fontSize:12,fontWeight:600,marginBottom:8,color:"var(--danger)"}}>⚠ Indicators</div>
                {(result.indicators||[]).map((ind,i)=>(
                  <div key={i} style={{fontSize:12,color:"var(--text2)",marginBottom:4,display:"flex",gap:6}}>
                    <span style={{color:"var(--danger)"}}>•</span>{ind}
                  </div>
                ))}
              </Card>
              <Card>
                <div style={{fontSize:12,fontWeight:600,marginBottom:8,color:"var(--warn)"}}>⊙ Artifacts</div>
                {(result.artifacts||[]).map((art,i)=>(
                  <div key={i} style={{fontFamily:"monospace",fontSize:11,color:"var(--accent)",
                    marginBottom:4,background:"var(--bg2)",padding:"2px 6px",borderRadius:4}}>{art}</div>
                ))}
              </Card>
            </div>
            <Card>
              <div style={{fontSize:12,fontWeight:600,marginBottom:8,color:"var(--success)"}}>✓ Recommendations</div>
              {(result.recommendations||[]).map((r,i)=>(
                <div key={i} style={{fontSize:12,color:"var(--text2)",marginBottom:4,display:"flex",gap:6}}>
                  <span style={{color:"var(--success)"}}>{i+1}.</span>{r}
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

const AnalyticsPage = ({data}) => {
  const {alerts, hourlyVolume, topAttacks, weeklyThreats} = data;
  
  // Setup safe values if backend async loading is in progress
  const hourly = hourlyVolume || Array.from({length:24},(_,i)=>rand(20,200));
  const attackDist = (topAttacks && topAttacks.length > 0) ? topAttacks : ATTACK_TYPES.slice(0,6).map(t=>({name:t.split(" ")[0],count:alerts.filter(a=>a.type===t).length}));

  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div><h1 style={{fontSize:20,fontWeight:700}}>Analytics & Reporting</h1>
        <p style={{fontSize:12,color:"var(--text2)"}}>Threat trends · Statistical analysis · Executive reports</p>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
        <Card>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}>
            <div style={{fontSize:13,fontWeight:600}}>Hourly Event Volume (24h)</div>
          </div>
          <MiniBarChart data={hourly} colors={["#00d4ff","#7b4fff"]} height={100}/>
          <div style={{display:"flex",justifyContent:"space-between",marginTop:4}}>
            {["00","06","12","18","Now"].map(l=><span key={l} style={{fontSize:10,color:"var(--text3)"}}>{l}</span>)}
          </div>
        </Card>
        <Card>
          <div style={{fontSize:13,fontWeight:600,marginBottom:12}}>Attack Type Distribution</div>
          <MiniBarChart data={attackDist.map(a=> a.count || a.val || 1)} colors={["#ff3b5c","#ff8c00","#ffd700","#00d4ff","#7b4fff","#00d4aa"]} height={100}/>
          <div style={{display:"flex",justifyContent:"space-between",marginTop:4}}>
            {attackDist.map(a=><span key={a.name} style={{fontSize:9,color:"var(--text3)"}}>{a.name.slice(0,6)}</span>)}
          </div>
        </Card>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12}}>
        {[
          {label:"Total Events (7d)",value:fmt((weeklyThreats || []).reduce((a,b)=>a+b.events,0) || 5400),icon:"⚡",color:"#00d4ff"},
          {label:"Avg. MTTR",value:"3.8h",icon:"⏱",color:"#ffd700"},
          {label:"Detection Rate",value:"97.4%",icon:"◎",color:"#00d4aa"},
          {label:"False Positive Rate",value:"2.8%",icon:"◇",color:"#ff3b5c"},
        ].map(({label,value,icon,color})=>(
          <Card key={label}>
            <div style={{fontSize:11,color:"var(--text2)",marginBottom:6}}>{label}</div>
            <div style={{fontSize:24,fontWeight:700,color}}>{value}</div>
          </Card>
        ))}
      </div>
      <Card>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <div style={{fontSize:13,fontWeight:600}}>Weekly Threat Summary</div>
          <div style={{display:"flex",gap:8}}>
            <button style={{padding:"5px 12px",borderRadius:7,border:"1px solid var(--border)",background:"transparent",
              color:"var(--text2)",cursor:"pointer",fontSize:11}}>📊 CSV Export</button>
            <button style={{padding:"5px 12px",borderRadius:7,border:"1px solid var(--accent)44",
              background:"var(--accent)15",color:"var(--accent)",cursor:"pointer",fontSize:11}}>📄 PDF Report</button>
          </div>
        </div>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
          <thead>
            <tr style={{borderBottom:"1px solid var(--border)"}}>
              {["Day","Events","Threats","Blocked","MTTR","Status"].map(h=>(
                <th key={h} style={{padding:"8px 12px",textAlign:"left",color:"var(--text3)",fontSize:11,fontWeight:600}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(weeklyThreats || []).map((summary,i)=>{
              return (
                <tr key={summary.day} style={{borderBottom:"1px solid var(--border)"}}>
                  <td style={{padding:"8px 12px",fontWeight:500}}>{summary.day}</td>
                  <td style={{padding:"8px 12px",color:"var(--text2)"}}>{fmt(summary.events)}</td>
                  <td style={{padding:"8px 12px",color:"var(--danger)"}}>{summary.threats}</td>
                  <td style={{padding:"8px 12px",color:"var(--success)"}}>{summary.blocked}</td>
                  <td style={{padding:"8px 12px",color:"var(--text2)"}}>{summary.mttr}h</td>
                  <td style={{padding:"8px 12px"}}><StatusBadge status={summary.status}/></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

const UsersPage = ({addToast}) => {
  const [users, setUsers] = useState([]);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("SOC Analyst");

  const loadUsers = async () => {
    try {
      const res = await axios.get("/api/users");
      setUsers(res.data);
    } catch(err) {
      addToast("Error", "Could not fetch user directory.", "error");
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleInvite = async (e) => {
    e.preventDefault();
    if(!inviteEmail.trim()) return;
    try {
      await axios.post("/api/users/invite", { email: inviteEmail, role: inviteRole });
      addToast("Invite Sent", `Invitation sent successfully to ${inviteEmail}`, "success");
      setInviteEmail("");
      setShowInvite(false);
      loadUsers();
    } catch(err) {
      addToast("Error", err.response?.data?.detail || "Could not invite user.", "error");
    }
  };

  const handleToggleStatus = async (userObj) => {
    try {
      await axios.put(`/api/users/${userObj.id}/status`);
      addToast("Operator Updated", `Toggled activation status for ${userObj.name}`, "success");
      loadUsers();
    } catch(err) {
      addToast("Forbidden", "Cannot change active status. Admin roles required.", "error");
    }
  };

  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div><h1 style={{fontSize:20,fontWeight:700}}>Users & Roles</h1>
          <p style={{fontSize:12,color:"var(--text2)"}}>RBAC management · Team access control</p>
        </div>
        <button onClick={()=>setShowInvite(!showInvite)}
          style={{padding:"7px 14px",borderRadius:7,border:"1px solid var(--accent)44",
            background:"var(--accent)15",color:"var(--accent)",cursor:"pointer",fontSize:12,fontWeight:600}}>
          + Invite User
        </button>
      </div>

      {showInvite && (
        <Card glow="#00d4ff">
          <div style={{fontSize:13,fontWeight:600,marginBottom:12}}>Invite Team Member</div>
          <form onSubmit={handleInvite} style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            <input value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} required
              placeholder="Email address" style={{flex:1,padding:"8px 12px",borderRadius:7,
                border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:13,outline:"none"}}/>
            <select value={inviteRole} onChange={e=>setInviteRole(e.target.value)}
              style={{padding:"8px 12px",borderRadius:7,border:"1px solid var(--border)",
                background:"var(--bg2)",color:"var(--text1)",fontSize:13,outline:"none"}}>
              {["SOC Analyst","Viewer","Admin"].map(r=><option key={r}>{r}</option>)}
            </select>
            <button type="submit"
              style={{padding:"8px 16px",borderRadius:7,border:"none",background:"var(--accent)",
                color:"var(--bg0)",cursor:"pointer",fontSize:13,fontWeight:600}}>Send Invite</button>
          </form>
        </Card>
      )}

      <Card style={{padding:0,overflow:"hidden"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
          <thead>
            <tr style={{borderBottom:"1px solid var(--border)",background:"var(--bg2)"}}>
              {["User","Email","Role","Status","Last Active","Actions"].map(h=>(
                <th key={h} style={{padding:"10px 16px",textAlign:"left",color:"var(--text3)",fontSize:11,fontWeight:600,letterSpacing:.5}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map(u=>(
              <tr key={u.id} style={{borderBottom:"1px solid var(--border)"}}>
                <td style={{padding:"12px 16px"}}>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <div style={{width:30,height:30,borderRadius:7,
                      background:"linear-gradient(135deg,var(--accent),var(--accent2))",
                      display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700}}>
                      {u.avatar}
                    </div>
                    <span style={{fontWeight:500}}>{u.name}</span>
                  </div>
                </td>
                <td style={{padding:"12px 16px",color:"var(--text2)",fontSize:12}}>{u.email}</td>
                <td style={{padding:"12px 16px"}}>
                  <span style={{padding:"3px 8px",borderRadius:5,fontSize:11,fontWeight:600,
                    background:u.role==="Admin"?"var(--accent2)20":u.role==="SOC Analyst"?"var(--accent)20":"var(--bg3)",
                    color:u.role==="Admin"?"var(--accent2)":u.role==="SOC Analyst"?"var(--accent)":"var(--text2)"}}>
                    {u.role}
                  </span>
                </td>
                <td style={{padding:"12px 16px"}}><StatusBadge status={u.status}/></td>
                <td style={{padding:"12px 16px",color:"var(--text3)",fontSize:12}}>{u.last_active}</td>
                <td style={{padding:"12px 16px"}}>
                  <div style={{display:"flex",gap:6}}>
                    <button onClick={()=>handleToggleStatus(u)}
                      style={{padding:"3px 8px",borderRadius:5,border:"1px solid var(--border)",
                        background:"transparent",color:"var(--text2)",cursor:"pointer",fontSize:11}}>
                      {u.status==="Active"?"Suspend":"Activate"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <div style={{fontSize:13,fontWeight:600,marginBottom:14}}>Role Permissions</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:12}}>
          {[
            {role:"Admin",color:"var(--accent2)",perms:["Full system access","User management","Configure integrations","View all data","Modify security policies"]},
            {role:"SOC Analyst",color:"var(--accent)",perms:["View & manage alerts","Create incidents","Run investigations","Access threat intel","Generate reports"]},
            {role:"Viewer",color:"var(--text2)",perms:["Read-only dashboard","View alerts (no actions)","View incidents","Download reports","No configuration access"]},
          ].map(({role,color,perms})=>(
            <div key={role} style={{background:"var(--bg2)",borderRadius:8,padding:"12px 14px",
              border:`1px solid ${color}30`}}>
              <div style={{fontSize:12,fontWeight:700,color,marginBottom:8}}>{role}</div>
              {perms.map(p=>(
                <div key={p} style={{fontSize:12,color:"var(--text2)",marginBottom:4,display:"flex",gap:6}}>
                  <span style={{color:color}}>✓</span>{p}
                </div>
              ))}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

const SettingsPage = ({user, setUser, addToast}) => {
  const [settings, setSettings] = useState({
    org_name:"Acme Corp",api_key:"sk-soc-••••••••••••4a2b",webhook_url:"https://hooks.acme.com/soc",
    alert_threshold:"High",email_notifs:true,slack_notifs:false,auto_block:true,
    retention_days:90,mfa_required:true,sso_enabled:false,
  });

  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePassword, setProfilePassword] = useState("");

  const loadSettings = async () => {
    try {
      const res = await axios.get("/api/auth/settings");
      setSettings(res.data);
    } catch(err) {
      addToast("Error", "Could not load settings.", "error");
    }
  };

  useEffect(() => {
    loadSettings();
    if(user) {
      setProfileName(user.name);
      setProfileEmail(user.email);
    }
  }, [user]);

  const toggle = async (k) => {
    try {
      const updated = { ...settings, [k]: !settings[k] };
      const res = await axios.put("/api/auth/settings", { [k]: !settings[k] });
      setSettings(res.data);
      addToast("Setting Saved", `Updated automation parameter.`, "success");
    } catch(err) {
      addToast("Error", "Could not save settings.", "error");
    }
  };

  const handleSaveOrg = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.put("/api/auth/settings", {
        org_name: settings.org_name,
        webhook_url: settings.webhook_url,
        alert_threshold: settings.alert_threshold
      });
      setSettings(res.data);
      addToast("Saved", "Organization settings successfully committed.", "success");
    } catch(err) {
      addToast("Error", "Could not save organization parameters.", "error");
    }
  };

  const handleRotateKey = async () => {
    try {
      const res = await axios.post("/api/auth/settings/rotate-key");
      setSettings(prev => ({ ...prev, api_key: res.data.api_key }));
      addToast("Rotated", "API auth credentials regenerated.", "success");
    } catch(err) {
      addToast("Error", "Could not rotate credentials.", "error");
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: profileName,
        email: profileEmail
      };
      if (profilePassword.trim()) {
        payload.password = profilePassword;
      }
      const res = await axios.put("/api/auth/me", payload);
      setUser(res.data);
      setProfilePassword("");
      addToast("Profile Updated", "Account credentials updated successfully.", "success");
    } catch(err) {
      addToast("Error", "Failed to update profile settings.", "error");
    }
  };

  const Toggle = ({k}) => (
    <div onClick={()=>toggle(k)} style={{
      width:36,height:20,borderRadius:10,cursor:"pointer",
      background:settings[k]?"var(--success)":"var(--bg3)",
      border:`1px solid ${settings[k]?"var(--success)":"var(--border)"}`,
      position:"relative",transition:"background .2s",flexShrink:0,
    }}>
      <div style={{
        width:14,height:14,borderRadius:7,background:"#fff",
        position:"absolute",top:2,left:settings[k]?18:2,transition:"left .2s",
      }}/>
    </div>
  );

  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div><h1 style={{fontSize:20,fontWeight:700}}>Settings</h1>
        <p style={{fontSize:12,color:"var(--text2)"}}>Platform configuration · Integrations · Security policies</p>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
        
        {/* User Account settings */}
        <Card>
          <div style={{fontSize:13,fontWeight:600,marginBottom:14}}>Operator Profile</div>
          <form onSubmit={handleUpdateProfile} style={{display:"flex",flexDirection:"column",gap:12}}>
            <div>
              <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>Operator Name</div>
              <input value={profileName} onChange={e=>setProfileName(e.target.value)} required
                style={{width:"100%",padding:"7px 10px",borderRadius:7,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:12,outline:"none"}}/>
            </div>
            <div>
              <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>Email Address</div>
              <input type="email" value={profileEmail} onChange={e=>setProfileEmail(e.target.value)} required
                style={{width:"100%",padding:"7px 10px",borderRadius:7,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:12,outline:"none"}}/>
            </div>
            <div>
              <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>Change Password</div>
              <input type="password" value={profilePassword} onChange={e=>setProfilePassword(e.target.value)} placeholder="Leave blank to keep current"
                style={{width:"100%",padding:"7px 10px",borderRadius:7,border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",fontSize:12,outline:"none"}}/>
            </div>
            <button type="submit"
              style={{alignSelf:"flex-start",padding:"7px 16px",borderRadius:7,border:"none",background:"var(--accent)",color:"var(--bg0)",cursor:"pointer",fontSize:12,fontWeight:600}}>
              Save Profile
            </button>
          </form>
        </Card>

        <Card>
          <div style={{fontSize:13,fontWeight:600,marginBottom:14}}>Organization Configuration</div>
          <form onSubmit={handleSaveOrg}>
            <div style={{marginBottom:12}}>
              <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>Organization Name</div>
              <input value={settings.org_name} onChange={e=>setSettings(p=>({...p,org_name:e.target.value}))}
                style={{width:"100%",padding:"7px 10px",borderRadius:7,border:"1px solid var(--border)",
                  background:"var(--bg2)",color:"var(--text1)",fontSize:12,outline:"none"}}/>
            </div>
            <div style={{marginBottom:12}}>
              <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>Webhook URL</div>
              <input value={settings.webhook_url} onChange={e=>setSettings(p=>({...p,webhook_url:e.target.value}))}
                style={{width:"100%",padding:"7px 10px",borderRadius:7,border:"1px solid var(--border)",
                  background:"var(--bg2)",color:"var(--text1)",fontSize:12,outline:"none"}}/>
            </div>
            <div style={{marginBottom:12}}>
              <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>API Key</div>
              <div style={{display:"flex",gap:6}}>
                <input value={settings.api_key} readOnly style={{flex:1,padding:"7px 10px",borderRadius:7,
                  border:"1px solid var(--border)",background:"var(--bg2)",color:"var(--text1)",
                  fontSize:12,outline:"none",fontFamily:"monospace"}}/>
                <button type="button" onClick={handleRotateKey}
                  style={{padding:"7px 12px",borderRadius:7,border:"1px solid var(--warn)44",
                    background:"var(--warn)15",color:"var(--warn)",cursor:"pointer",fontSize:11,fontWeight:600}}>Rotate</button>
              </div>
            </div>
            <button type="submit"
              style={{padding:"7px 16px",borderRadius:7,border:"none",background:"var(--accent)",
                color:"var(--bg0)",cursor:"pointer",fontSize:12,fontWeight:600}}>Save Org Settings</button>
          </form>
        </Card>

        <Card>
          <div style={{fontSize:13,fontWeight:600,marginBottom:14}}>Notifications & Automation</div>
          {[
            ["Email Alerts","email_notifs"],["Slack Integration","slack_notifs"],
            ["Auto-block Critical IPs","auto_block"],["Require MFA","mfa_required"],["SSO / SAML","sso_enabled"]
          ].map(([label,key])=>(
            <div key={key} style={{display:"flex",justifyContent:"space-between",alignItems:"center",
              padding:"8px 0",borderBottom:"1px solid var(--border)"}}>
              <div>
                <div style={{fontSize:13}}>{label}</div>
              </div>
              <Toggle k={key}/>
            </div>
          ))}
          <div style={{marginTop:12}}>
            <div style={{fontSize:11,color:"var(--text3)",marginBottom:4,fontWeight:600}}>Alert Threshold</div>
            <select value={settings.alert_threshold} onChange={e=>setSettings(p=>({...p,alert_threshold:e.target.value}))}
              style={{padding:"7px 10px",borderRadius:7,border:"1px solid var(--border)",
                background:"var(--bg2)",color:"var(--text1)",fontSize:12,outline:"none",width:"100%"}}>
              {SEVERITIES.map(s=><option key={s}>{s}</option>)}
            </select>
          </div>
        </Card>

        <Card>
          <div style={{fontSize:13,fontWeight:600,marginBottom:14}}>Integrations</div>
          {[
            {name:"Splunk SIEM",status:"Connected",icon:"🔵"},
            {name:"Elastic Stack",status:"Connected",icon:"🟡"},
            {name:"CrowdStrike Falcon",status:"Disconnected",icon:"🔴"},
            {name:"Microsoft Sentinel",status:"Connected",icon:"🔵"},
            {name:"Palo Alto XSOAR",status:"Disconnected",icon:"🔴"},
          ].map(({name,status,icon})=>(
            <div key={name} style={{display:"flex",justifyContent:"space-between",alignItems:"center",
              padding:"8px 0",borderBottom:"1px solid var(--border)"}}>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                <span>{icon}</span>
                <span style={{fontSize:12,fontWeight:500}}>{name}</span>
              </div>
              <div style={{display:"flex",gap:6,alignItems:"center"}}>
                <StatusBadge status={status}/>
                <button type="button" onClick={()=>addToast("Integration",`${name} state toggled.`, "success")}
                  style={{padding:"3px 8px",borderRadius:5,border:"1px solid var(--border)",
                    background:"transparent",color:"var(--text2)",cursor:"pointer",fontSize:11}}>
                  {status==="Connected"?"Disconnect":"Connect"}
                </button>
              </div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
};

const AuditLogs = ({data}) => {
  const {auditLogs} = data;
  return (
    <div style={{padding:"20px",display:"flex",flexDirection:"column",gap:16}}>
      <div><h1 style={{fontSize:20,fontWeight:700}}>Audit Logs</h1>
        <p style={{fontSize:12,color:"var(--text2)"}}>Immutable audit trail · Compliance & forensics</p>
      </div>
      <Card style={{padding:0,overflow:"hidden"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
          <thead>
            <tr style={{borderBottom:"1px solid var(--border)",background:"var(--bg2)"}}>
              {["Log ID","User","Action","Resource","Source IP","Result","Timestamp"].map(h=>(
                <th key={h} style={{padding:"10px 14px",textAlign:"left",color:"var(--text3)",fontSize:11,fontWeight:600}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(auditLogs || []).map((l,i)=>(
              <tr key={l.log_id+i} style={{borderBottom:"1px solid var(--border)",transition:"background .1s"}}
                onMouseEnter={e=>e.currentTarget.style.background="var(--bg2)"}
                onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                <td style={{padding:"8px 14px",fontFamily:"monospace",fontSize:10,color:"var(--text3)"}}>{l.log_id}</td>
                <td style={{padding:"8px 14px",fontWeight:500}}>{l.user}</td>
                <td style={{padding:"8px 14px"}}>
                  <span style={{fontFamily:"monospace",fontSize:11,padding:"2px 6px",borderRadius:4,
                    background:"var(--bg3)",color:"var(--accent)"}}>{l.action}</span>
                </td>
                <td style={{padding:"8px 14px",color:"var(--text2)"}}>{l.resource}</td>
                <td style={{padding:"8px 14px",fontFamily:"monospace",fontSize:11,color:"var(--text3)"}}>{l.ip}</td>
                <td style={{padding:"8px 14px"}}>
                  <span style={{color:l.result==="Success"?"var(--success)":"var(--danger)",fontWeight:600,fontSize:11}}>
                    {l.result==="Success"?"✓":"✕"} {l.result}
                  </span>
                </td>
                <td style={{padding:"8px 14px",color:"var(--text3)",fontSize:11}}>{new Date(l.time).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

// ─── App root ──────────────────────────────────────────────────────────────
export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [toasts, setToasts] = useState([]);
  
  // Custom router helper states
  const [activePrompt, setActivePrompt] = useState("");
  const [showIncidentModal, setShowIncidentModal] = useState(false);

  // Core API Database variables
  const [alerts, setAlerts] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [analytics, setAnalytics] = useState({
    kpis: { events: 0, threats: 0, blocked: 0, score: 50 },
    severity: { Critical: 0, High: 0, Medium: 0, Low: 0 },
    topAttacks: [],
    hourlyVolume: [],
    trendData: { labels: [], critical: [], high: [], medium: [] },
    weeklyThreats: []
  });

  const addToast = useCallback((title, msg, type="success") => {
    const id = Date.now();
    setToasts(prev=>[...prev,{id,title,msg,type}]);
    setTimeout(()=>setToasts(prev=>prev.filter(t=>t.id!==id)), 4000);
  },[]);

  // Dynamic user logout flow
  const logout = () => {
    localStorage.removeItem("token");
    delete axios.defaults.headers.common["Authorization"];
    setUser(null);
    addToast("Logged Out", "Operator session destroyed successfully.", "success");
  };

  // Main synchronous DB refresher
  const reloadData = async () => {
    if (!user) return;
    try {
      const [alertsRes, incidentsRes, analyticsRes, logsRes] = await Promise.all([
        axios.get("/api/alerts"),
        axios.get("/api/incidents"),
        axios.get("/api/analytics"),
        axios.get("/api/audit-logs")
      ]);
      setAlerts(alertsRes.data);
      setIncidents(incidentsRes.data);
      setAnalytics(analyticsRes.data);
      setAuditLogs(logsRes.data);
    } catch (err) {
      console.error("Error refreshing dashboard database sync:", err);
    }
  };

  // Check auth session on startup
  useEffect(() => {
    const initAuth = async () => {
      const localToken = localStorage.getItem("token");
      if (localToken && localToken !== "undefined" && localToken !== "null") {
        console.log("[Auth Startup] Found pre-existing session token, validating operator session...");
        try {
          axios.defaults.headers.common["Authorization"] = `Bearer ${localToken}`;
          const res = await axios.get("/api/auth/me");
          console.log("[Auth Startup] Operator session restored successfully for:", res.data.email);
          setUser(res.data);
        } catch (err) {
          console.error("[Auth Startup] Stored token is invalid or expired. Destroying session.", err);
          localStorage.removeItem("token");
          delete axios.defaults.headers.common["Authorization"];
        }
      } else {
        console.log("[Auth Startup] No active operator session found. Routing to login console.");
      }
      setAuthLoading(false);
    };
    initAuth();
  }, []);

  // Sync data on login or session changes
  useEffect(() => {
    if (user) {
      reloadData();
      // Setup dynamic REST polling every 3 seconds
      const pollTimer = setInterval(() => {
        reloadData();
      }, 3000);
      return () => clearInterval(pollTimer);
    }
  }, [user]);

  // Set axios error interceptors to log out user on 401
  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response && error.response.status === 401) {
          logout();
        }
        return Promise.reject(error);
      }
    );
    return () => {
      axios.interceptors.response.eject(interceptor);
    };
  }, []);

  if (authLoading) {
    return (
      <div style={{display:"flex",height:"100vh",width:"100vw",alignItems:"center",justifyContent:"center",background:"var(--bg0)",color:"var(--text1)"}}>
        <div style={{fontSize:14,letterSpacing:1,fontWeight:500,animation:"pulse 1.5s infinite"}}>INITIALIZING SENTRYSOC CORE ENGINE...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <style>{CSS}</style>
        <AuthScreen setUser={setUser} addToast={addToast} />
        <Toast toasts={toasts} />
      </>
    );
  }

  // Common properties injected into visual sub-panels
  const sharedProps = {
    data: {
      alerts,
      incidents,
      auditLogs,
      ...analytics
    },
    user,
    setUser,
    addToast,
    reloadData,
    setPrompt: (text) => setActivePrompt(text),
    openIncidentModal: () => setShowIncidentModal(true)
  };

  return (
    <HashRouter>
      <style>{CSS}
        {`@keyframes pulse{0%,100%{opacity:.4}50%{opacity:1}}
         @keyframes fadeIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
         @keyframes slideIn{from{opacity:0;transform:translateX(20px)}to{opacity:1;transform:none}}
         @keyframes scanBar{0%{width:0;margin-left:0}50%{width:60%;margin-left:20%}100%{width:0;margin-left:100%}}`}
      </style>
      <div style={{display:"flex",height:"100vh",overflow:"hidden",fontFamily:"'Outfit',sans-serif"}}>
        
        {/* Router Context Navigation */}
        <Routes>
          <Route path="/" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="dashboard" />} />
          <Route path="/alerts" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="alerts" />} />
          <Route path="/incidents" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="incidents" />} />
          <Route path="/threat" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="threat" />} />
          <Route path="/copilot" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="copilot" />} />
          <Route path="/analyzer" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="analyzer" />} />
          <Route path="/analytics" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="analytics" />} />
          <Route path="/users" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="users" />} />
          <Route path="/settings" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="settings" />} />
          <Route path="/audit" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="audit" />} />
          <Route path="*" element={<Sidebar collapsed={collapsed} setCollapsed={setCollapsed} activeTab="dashboard" />} />
        </Routes>

        <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
          <Topbar alerts={alerts} user={user} logout={logout} addToast={addToast} />
          <div style={{flex:1,overflowY:"auto"}}>
            <Routes>
              <Route path="/" element={<Dashboard {...sharedProps} />} />
              <Route path="/alerts" element={<AlertsPage {...sharedProps} />} />
              <Route path="/incidents" element={<IncidentsPage {...sharedProps} />} />
              <Route path="/threat" element={<ThreatIntel {...sharedProps} />} />
              <Route path="/copilot" element={<AICopilot user={user} initialPrompt={activePrompt} clearInitialPrompt={()=>setActivePrompt("")} addToast={addToast} />} />
              <Route path="/analyzer" element={<FileAnalyzer {...sharedProps} />} />
              <Route path="/analytics" element={<AnalyticsPage {...sharedProps} />} />
              <Route path="/users" element={<UsersPage {...sharedProps} />} />
              <Route path="/settings" element={<SettingsPage {...sharedProps} />} />
              <Route path="/audit" element={<AuditLogs {...sharedProps} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </div>

        {/* Dynamic Modals & Notifications */}
        {showIncidentModal && (
          <CreateIncidentModal 
            onClose={() => setShowIncidentModal(false)} 
            addToast={addToast} 
            reloadData={reloadData} 
          />
        )}
        <Toast toasts={toasts} />
      </div>
    </HashRouter>
  );
}
