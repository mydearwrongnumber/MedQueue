import { useState, useRef } from "react";

// ─── App Owner Config (editable via admin panel) ──────────────────────────────
const DEFAULT_CONFIG = {
  serviceFee: 20,           // ₹ added per booking → goes to app owner
  subscriptionFee: 999,     // ₹ doctor pays on registration
  ownerUpiId: "medqueue@ybl",
  ownerName: "MedQueue App",
  ownerAccountHolder: "MedQueue Technologies",
  ownerBankName: "HDFC Bank",
  ownerAccountNumber: "XXXXXXXXXXXX",
  ownerIfsc: "HDFC0001234",
  adminPassword: "admin123",
};

const SPECIALIZATIONS = [
  "General Physician","Cardiologist","Dermatologist","Orthopedist",
  "Pediatrician","ENT Specialist","Neurologist","Gynecologist","Ophthalmologist","Psychiatrist"
];
const QUALIFICATIONS = [
  "MBBS","MD","MS","DM","MCh","MBBS, MD","MBBS, MS",
  "BDS","MDS","BAMS","BHMS","DNB","PhD (Medical)","Others"
];
const GENDERS = ["Male","Female","Non-binary"];

const T = { dark:"#085041", mid:"#0F6E56", base:"#1D9E75", light:"#5DCAA5", pale:"#E1F5EE" };
const ERR = "#A32D2D", ERR_BG = "#FCEBEB";
const GOLD = "#B7860B", GOLD_BG = "#FFF8E1";

const DEMO_DOCTORS = [
  {
    id:1, name:"Dr. Priya Nair", qualification:"MBBS, MD", phone:"9876543210",
    spec:"General Physician", start:"09:00", end:"13:00", totalTokens:20,
    currentToken:4, avgMin:10, certNumber:"KMC-12345",
    consultationFee:300, freeRevisitDays:7,
    upiId:"priya.nair@ybl", accountHolder:"Priya Nair", bankName:"SBI",
    accountNumber:"XXXXXXXX1234", ifscCode:"SBIN0001234",
    receptionistEnabled:false, receptionistMode:null,
    subscriptionPaid:true, isActive:true
  },
  {
    id:2, name:"Dr. Arjun Menon", qualification:"MBBS, DM", phone:"9812345678",
    spec:"Cardiologist", start:"10:00", end:"14:00", totalTokens:15,
    currentToken:2, avgMin:15, certNumber:"",
    consultationFee:600, freeRevisitDays:14,
    upiId:"arjun.menon@paytm", accountHolder:"Arjun Menon", bankName:"HDFC Bank",
    accountNumber:"XXXXXXXX5678", ifscCode:"HDFC0002345",
    receptionistEnabled:false, receptionistMode:null,
    subscriptionPaid:true, isActive:true
  },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────
const isValidPhone = p => p.replace(/\D/g,"").length >= 10;
const normalizePhone = p => p.replace(/\D/g,"");
const fmt = n => "₹" + Number(n).toLocaleString("en-IN");

function getWaitTime(doc, myToken) {
  const ahead = myToken - doc.currentToken;
  if (ahead <= 0) return "your turn now";
  const m = ahead * doc.avgMin;
  return m < 60 ? `~${m} min` : `~${Math.floor(m/60)}h ${m%60}m`;
}
function getNextToken(doc, bookings) {
  const taken = bookings.filter(b=>b.doctorId===doc.id).map(b=>b.token);
  for (let i = doc.currentToken+1; i <= doc.totalTokens; i++) if (!taken.includes(i)) return i;
  return null;
}
function tokensFree(doc, bookings) {
  return doc.totalTokens - bookings.filter(b=>b.doctorId===doc.id).length;
}
function isFreeRevisit(patientId, doc, bookings) {
  if (!doc.freeRevisitDays || doc.freeRevisitDays === 0) return false;
  const cutoff = Date.now() - doc.freeRevisitDays * 86400000;
  return bookings.some(b =>
    b.patientId === patientId &&
    b.doctorId  === doc.id &&
    (b.paymentStatus === "paid" || b.paymentStatus === "free") &&
    b.paidAt >= cutoff
  );
}
function upiQr(upiId, name, amount) {
  const data = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name)}&am=${amount}&cu=INR`;
  return `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(data)}`;
}

// ─── Shared UI ───────────────────────────────────────────────────────────────
function Stars({ value, onChange, size=28, readonly=false }) {
  const [hover, setHover] = useState(0);
  return (
    <div style={{display:"flex",gap:4}}>
      {[1,2,3,4,5].map(s=>(
        <span key={s}
          onClick={()=>!readonly&&onChange&&onChange(s)}
          onMouseEnter={()=>!readonly&&setHover(s)}
          onMouseLeave={()=>!readonly&&setHover(0)}
          style={{fontSize:size,cursor:readonly?"default":"pointer",
            color:s<=(hover||value)?"#EF9F27":"#D3D1C7",transition:"color .1s",lineHeight:1}}>★</span>
      ))}
    </div>
  );
}
function Toast({ msg, isErr }) {
  if (!msg) return null;
  return (
    <div style={{position:"fixed",top:0,left:0,right:0,zIndex:9999,
      background:isErr?ERR:T.mid,color:"#fff",padding:"13px 20px",
      textAlign:"center",fontSize:14,fontWeight:500,letterSpacing:.2}}>{msg}</div>
  );
}
function Field({ label, required, error, note, children }) {
  return (
    <div>
      <label style={{fontSize:13,color:"#555",display:"block",marginBottom:5,fontWeight:500}}>
        {label}{required&&<span style={{color:ERR,marginLeft:3}}>*</span>}
      </label>
      {children}
      {note&&!error&&<div style={{fontSize:11,color:"#aaa",marginTop:4}}>{note}</div>}
      {error&&<div style={{fontSize:12,color:ERR,marginTop:4}}>{error}</div>}
    </div>
  );
}
function TInput({ value, onChange, placeholder, type="text", maxLength, disabled, prefix, style:sx={} }) {
  return (
    <div style={{position:"relative"}}>
      {prefix&&<span style={{position:"absolute",left:13,top:"50%",transform:"translateY(-50%)",
        fontSize:15,color:"#555",pointerEvents:"none"}}>{prefix}</span>}
      <input type={type} value={value} onChange={onChange} placeholder={placeholder}
        maxLength={maxLength} disabled={disabled}
        style={{width:"100%",padding:`11px 13px 11px ${prefix?"32px":"13px"}`,fontSize:15,
          border:`1.5px solid ${T.pale}`,borderRadius:10,boxSizing:"border-box",outline:"none",
          background:disabled?"#f5f5f5":"#fff",color:disabled?"#999":"#000",...sx}} />
    </div>
  );
}
function TSelect({ value, onChange, children }) {
  return (
    <select value={value} onChange={onChange}
      style={{width:"100%",padding:"11px 13px",fontSize:15,border:`1.5px solid ${T.pale}`,
        borderRadius:10,background:"#fff",outline:"none",boxSizing:"border-box"}}>
      {children}
    </select>
  );
}
function GenderPicker({ value, onChange }) {
  return (
    <div style={{display:"flex",gap:8}}>
      {GENDERS.map(g=>(
        <button key={g} onClick={()=>onChange(g)}
          style={{flex:1,padding:"10px 4px",border:`2px solid ${value===g?T.mid:T.pale}`,
            borderRadius:10,background:value===g?T.pale:"#fff",
            color:value===g?T.dark:"#666",fontWeight:value===g?700:400,
            fontSize:12,cursor:"pointer",transition:"all .15s"}}>
          {g==="Male"?"♂":g==="Female"?"♀":"⚧"} {g}
        </button>
      ))}
    </div>
  );
}
function StatBox({ label, value, color, sub }) {
  return (
    <div style={{flex:1,background:"#F1EFE8",borderRadius:12,padding:"12px 8px",textAlign:"center"}}>
      <div style={{fontSize:9,color:"#888",fontWeight:600,textTransform:"uppercase",letterSpacing:.8,marginBottom:3}}>{label}</div>
      <div style={{fontSize:26,fontWeight:700,color:color||T.mid,lineHeight:1}}>{value}</div>
      {sub&&<div style={{fontSize:10,color:"#aaa",marginTop:2}}>{sub}</div>}
    </div>
  );
}
function BackBtn({ onClick, label="← Back" }) {
  return (
    <button onClick={onClick}
      style={{background:"none",border:"none",color:T.mid,fontSize:14,
        cursor:"pointer",padding:"0 0 16px",fontWeight:500,display:"block"}}>{label}</button>
  );
}
function SectionTitle({ children }) {
  return <div style={{fontWeight:700,fontSize:16,color:T.dark,marginBottom:18}}>{children}</div>;
}
function Divider({ label }) {
  return (
    <div style={{display:"flex",alignItems:"center",gap:10,margin:"6px 0"}}>
      <div style={{flex:1,height:1,background:"#EAE8E0"}} />
      {label&&<div style={{fontSize:11,color:"#bbb",fontWeight:500}}>{label}</div>}
      <div style={{flex:1,height:1,background:"#EAE8E0"}} />
    </div>
  );
}

// ─── PAYMENT MODAL ────────────────────────────────────────────────────────────
// In production: replace handleConfirm with Razorpay/Stripe SDK call
// const rzp = new window.Razorpay({ key:"RAZORPAY_KEY_ID", amount:totalPaise, ... });
// rzp.open();
function PaymentModal({ doc, patientName, appConfig, onSuccess, onCancel }) {
  const [step, setStep]       = useState("info"); // info | processing | done
  const [method, setMethod]   = useState("upi");  // upi | bank

  const total   = (doc.consultationFee||0) + (appConfig.serviceFee||0);
  const qrSrc   = doc.upiId ? upiQr(doc.upiId, doc.name, total) : null;

  const handleConfirm = () => {
    setStep("processing");
    // ── PAYMENT GATEWAY INTEGRATION POINT ──────────────────────────────────
    // Replace this setTimeout with your actual gateway call, e.g.:
    //   const rzp = new window.Razorpay({ key, amount: total*100, currency:"INR",
    //     name:"MedQueue", description:`Consultation - ${doc.name}`,
    //     prefill:{ name:patientName }, handler: resp => { onSuccess(resp.razorpay_payment_id); }});
    //   rzp.open();
    // ───────────────────────────────────────────────────────────────────────
    setTimeout(() => { setStep("done"); }, 1500);
  };

  if (step==="done") return (
    <div style={modalWrap}>
      <div style={modalBox}>
        <div style={{textAlign:"center",padding:"32px 20px"}}>
          <div style={{fontSize:64,marginBottom:12}}>✅</div>
          <div style={{fontWeight:700,fontSize:20,color:T.dark,marginBottom:6}}>Payment Successful!</div>
          <div style={{fontSize:14,color:"#666",marginBottom:4}}>
            {fmt(doc.consultationFee)} paid to {doc.name}
          </div>
          <div style={{fontSize:13,color:"#aaa",marginBottom:24}}>
            +{fmt(appConfig.serviceFee)} service fee collected by MedQueue
          </div>
          <button onClick={()=>onSuccess("SIMULATED_" + Date.now())}
            style={primaryBtn}>Confirm & Get Token</button>
        </div>
      </div>
    </div>
  );

  if (step==="processing") return (
    <div style={modalWrap}>
      <div style={modalBox}>
        <div style={{textAlign:"center",padding:"48px 20px"}}>
          <div style={{fontSize:40,marginBottom:16,animation:"spin 1s linear infinite"}}>⏳</div>
          <div style={{fontWeight:600,fontSize:16,color:T.dark}}>Processing Payment…</div>
          <div style={{fontSize:13,color:"#aaa",marginTop:8}}>Please do not close this window</div>
        </div>
      </div>
    </div>
  );

  return (
    <div style={modalWrap}>
      <div style={{...modalBox,maxHeight:"92vh",overflowY:"auto"}}>
        {/* header */}
        <div style={{background:`linear-gradient(135deg,${T.dark},${T.mid})`,
          borderRadius:"16px 16px 0 0",padding:"20px",color:"#fff",margin:"-20px -20px 20px"}}>
          <div style={{fontSize:12,opacity:.6,marginBottom:4}}>Pay to book consultation</div>
          <div style={{fontWeight:700,fontSize:18}}>{doc.name}</div>
          <div style={{fontSize:13,opacity:.7}}>{doc.qualification} · {doc.spec}</div>
        </div>

        {/* amount breakdown */}
        <div style={{background:"#F8F8F5",borderRadius:12,padding:"14px 16px",marginBottom:18}}>
          <div style={{fontSize:12,color:"#888",fontWeight:600,textTransform:"uppercase",letterSpacing:.6,marginBottom:10}}>Amount Breakdown</div>
          {[
            ["Consultation Fee", fmt(doc.consultationFee||0), T.dark],
            ["MedQueue Service Fee", fmt(appConfig.serviceFee||0), "#888"],
          ].map(([l,v,c])=>(
            <div key={l} style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
              <span style={{fontSize:14,color:"#666"}}>{l}</span>
              <span style={{fontSize:14,fontWeight:600,color:c}}>{v}</span>
            </div>
          ))}
          <Divider />
          <div style={{display:"flex",justifyContent:"space-between",marginTop:6}}>
            <span style={{fontSize:16,fontWeight:700,color:T.dark}}>Total</span>
            <span style={{fontSize:20,fontWeight:800,color:T.mid}}>{fmt(total)}</span>
          </div>
        </div>

        {/* method tabs */}
        <div style={{display:"flex",background:"#F1EFE8",borderRadius:10,padding:3,gap:3,marginBottom:16}}>
          {[["upi","📱 UPI / QR"],["bank","🏦 Bank Transfer"]].map(([m,label])=>(
            <button key={m} onClick={()=>setMethod(m)}
              style={{flex:1,padding:"8px 0",border:"none",borderRadius:8,
                background:method===m?"#fff":"transparent",
                color:method===m?T.dark:"#888",fontWeight:method===m?700:400,
                fontSize:13,cursor:"pointer",transition:"all .2s"}}>{label}</button>
          ))}
        </div>

        {method==="upi"?(
          <div style={{textAlign:"center"}}>
            {doc.upiId?(
              <>
                <div style={{fontSize:13,color:"#888",marginBottom:12}}>
                  Scan QR or pay to UPI ID
                </div>
                <div style={{display:"flex",justifyContent:"center",marginBottom:12}}>
                  <img src={qrSrc} alt="UPI QR"
                    style={{width:160,height:160,borderRadius:12,
                      border:`2px solid ${T.pale}`,background:"#fff",padding:4}} />
                </div>
                <div style={{background:T.pale,borderRadius:10,padding:"10px 16px",
                  display:"inline-block",marginBottom:8}}>
                  <div style={{fontSize:12,color:"#888",marginBottom:2}}>UPI ID</div>
                  <div style={{fontWeight:700,fontSize:15,color:T.dark,letterSpacing:.3}}>
                    {doc.upiId}
                  </div>
                </div>
                <div style={{fontSize:12,color:"#aaa",marginBottom:16}}>
                  Pay exactly {fmt(total)} and click confirm below
                </div>
              </>
            ):(
              <div style={{padding:"24px",background:"#F8F8F5",borderRadius:12,
                marginBottom:16,color:"#aaa",fontSize:14}}>
                Doctor hasn't added UPI ID yet.<br/>Please use bank transfer.
              </div>
            )}
          </div>
        ):(
          <div style={{background:"#F8F8F5",borderRadius:12,padding:"14px 16px",marginBottom:16}}>
            {[
              ["Account Holder", doc.accountHolder||"—"],
              ["Bank", doc.bankName||"—"],
              ["Account No.", doc.accountNumber||"—"],
              ["IFSC", doc.ifscCode||"—"],
            ].map(([l,v])=>(
              <div key={l} style={{display:"flex",justifyContent:"space-between",
                padding:"7px 0",borderBottom:"1px solid #EEECE6"}}>
                <span style={{fontSize:13,color:"#888"}}>{l}</span>
                <span style={{fontSize:13,fontWeight:600,color:T.dark}}>{v}</span>
              </div>
            ))}
            <div style={{fontSize:12,color:"#aaa",marginTop:10,textAlign:"center"}}>
              Transfer {fmt(total)} and click confirm below
            </div>
          </div>
        )}

        <div style={{fontSize:11,color:"#bbb",textAlign:"center",marginBottom:16,lineHeight:1.6}}>
          By confirming, you acknowledge that you have completed the transfer.<br/>
          {fmt(doc.consultationFee)} → Doctor · {fmt(appConfig.serviceFee)} → MedQueue
        </div>

        <button onClick={handleConfirm} style={{...primaryBtn,marginBottom:10}}>
          ✓ I Have Paid — Confirm & Get Token
        </button>
        <button onClick={onCancel}
          style={{width:"100%",padding:"11px",background:"transparent",
            border:"1px solid #D3D1C7",borderRadius:10,fontSize:14,
            cursor:"pointer",color:"#888"}}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// ─── SUBSCRIPTION PAYMENT ─────────────────────────────────────────────────────
function SubscriptionPayment({ doc, appConfig, onSuccess, onSkip }) {
  const [step, setStep] = useState("info"); // info | processing | done
  const qrSrc = appConfig.ownerUpiId
    ? upiQr(appConfig.ownerUpiId, appConfig.ownerName, appConfig.subscriptionFee) : null;

  const handlePay = () => {
    setStep("processing");
    // ── PAYMENT GATEWAY INTEGRATION POINT (Subscription) ──────────────────
    // Same as PaymentModal — replace with Razorpay/Stripe call
    // ───────────────────────────────────────────────────────────────────────
    setTimeout(()=>setStep("done"), 1500);
  };

  if (step==="done") return (
    <div style={{textAlign:"center",padding:"32px 0"}}>
      <div style={{fontSize:64,marginBottom:12}}>🎉</div>
      <div style={{fontWeight:700,fontSize:20,color:T.dark,marginBottom:8}}>
        Subscription Activated!
      </div>
      <div style={{fontSize:14,color:"#666",marginBottom:24}}>
        Welcome to MedQueue, {doc.name}.<br/>Your clinic is now live.
      </div>
      <button onClick={onSuccess} style={primaryBtn}>Continue →</button>
    </div>
  );

  if (step==="processing") return (
    <div style={{textAlign:"center",padding:"48px 0"}}>
      <div style={{fontSize:40,marginBottom:16}}>⏳</div>
      <div style={{fontWeight:600,fontSize:16,color:T.dark}}>Verifying Payment…</div>
    </div>
  );

  return (
    <div>
      <div style={{background:`linear-gradient(135deg,${T.dark},${T.mid})`,
        borderRadius:18,padding:"24px",color:"#fff",textAlign:"center",marginBottom:24}}>
        <div style={{fontSize:40,marginBottom:8}}>🏥</div>
        <div style={{fontWeight:700,fontSize:20,marginBottom:4}}>MedQueue Subscription</div>
        <div style={{fontSize:13,opacity:.7,marginBottom:16}}>
          One-time registration fee to join the platform
        </div>
        <div style={{fontWeight:800,fontSize:44}}>{fmt(appConfig.subscriptionFee)}</div>
        <div style={{fontSize:12,opacity:.5,marginTop:4}}>paid to {appConfig.ownerName}</div>
      </div>

      <div style={{background:"#F8F8F5",borderRadius:12,padding:"14px 16px",marginBottom:16}}>
        <div style={{fontSize:12,color:"#888",fontWeight:600,textTransform:"uppercase",
          letterSpacing:.6,marginBottom:12}}>Pay via UPI</div>
        {qrSrc&&(
          <div style={{textAlign:"center",marginBottom:12}}>
            <img src={qrSrc} alt="QR" style={{width:150,height:150,borderRadius:10,
              border:`2px solid ${T.pale}`,padding:4,background:"#fff"}} />
          </div>
        )}
        <div style={{textAlign:"center"}}>
          <div style={{fontSize:12,color:"#aaa",marginBottom:4}}>UPI ID</div>
          <div style={{fontWeight:700,fontSize:15,color:T.dark}}>{appConfig.ownerUpiId}</div>
        </div>
      </div>

      <div style={{background:"#F8F8F5",borderRadius:12,padding:"14px 16px",marginBottom:20}}>
        <div style={{fontSize:12,color:"#888",fontWeight:600,textTransform:"uppercase",
          letterSpacing:.6,marginBottom:10}}>Or Bank Transfer</div>
        {[
          ["Account Holder", appConfig.ownerAccountHolder],
          ["Bank", appConfig.ownerBankName],
          ["Account No.", appConfig.ownerAccountNumber],
          ["IFSC", appConfig.ownerIfsc],
        ].map(([l,v])=>(
          <div key={l} style={{display:"flex",justifyContent:"space-between",
            padding:"6px 0",borderBottom:"1px solid #EEECE6"}}>
            <span style={{fontSize:13,color:"#888"}}>{l}</span>
            <span style={{fontSize:13,fontWeight:600,color:T.dark}}>{v}</span>
          </div>
        ))}
      </div>

      <button onClick={handlePay} style={{...primaryBtn,marginBottom:10}}>
        ✓ I Have Paid — Activate Subscription
      </button>
      <button onClick={onSkip}
        style={{width:"100%",padding:"11px",background:"transparent",
          border:"1px solid #D3D1C7",borderRadius:10,fontSize:14,
          cursor:"pointer",color:"#aaa"}}>
        Pay Later (limited access)
      </button>
    </div>
  );
}

// ─── ADMIN PANEL ──────────────────────────────────────────────────────────────
function AdminPanel({ appConfig, setAppConfig, doctors, bookings, onBack }) {
  const [cfg, setCfg]       = useState({...appConfig});
  const [saved, setSaved]   = useState(false);
  const [tab, setTab]       = useState("config"); // config | revenue

  const totalServiceFees = bookings.filter(b=>b.paymentStatus==="paid")
    .reduce((s,b)=>s+(b.serviceFee||0), 0);
  const totalSubscriptions = doctors.filter(d=>d.subscriptionPaid).length * appConfig.subscriptionFee;
  const totalRevenue = totalServiceFees + totalSubscriptions;

  const save = () => {
    setAppConfig({...cfg});
    setSaved(true);
    setTimeout(()=>setSaved(false), 2000);
  };

  return (
    <div>
      <BackBtn onClick={onBack} />
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:20}}>
        <div style={{width:40,height:40,borderRadius:12,background:GOLD_BG,
          display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>⚙️</div>
        <div>
          <div style={{fontWeight:700,fontSize:18,color:T.dark}}>Admin Panel</div>
          <div style={{fontSize:12,color:"#aaa"}}>App Owner Configuration</div>
        </div>
      </div>

      <div style={{display:"flex",background:"#F1EFE8",borderRadius:10,padding:3,gap:3,marginBottom:22}}>
        {[["config","⚙ Config"],["revenue","💰 Revenue"]].map(([t,l])=>(
          <button key={t} onClick={()=>setTab(t)}
            style={{flex:1,padding:"9px 0",border:"none",borderRadius:8,
              background:tab===t?"#fff":"transparent",
              color:tab===t?T.dark:"#888",fontWeight:tab===t?700:400,
              fontSize:13,cursor:"pointer"}}>{l}</button>
        ))}
      </div>

      {tab==="config"&&(
        <div style={{display:"flex",flexDirection:"column",gap:16}}>
          <div style={{fontWeight:600,fontSize:14,color:T.dark}}>Fees</div>
          <Field label="Service Fee per Booking (₹)" note="Added on top of doctor's fee → goes to app owner">
            <TInput value={cfg.serviceFee} type="number" prefix="₹"
              onChange={e=>setCfg(p=>({...p,serviceFee:Number(e.target.value)}))} />
          </Field>
          <Field label="Doctor Subscription / Registration Fee (₹)">
            <TInput value={cfg.subscriptionFee} type="number" prefix="₹"
              onChange={e=>setCfg(p=>({...p,subscriptionFee:Number(e.target.value)}))} />
          </Field>

          <Divider label="App Owner Payment Details" />
          <Field label="Owner / Business Name">
            <TInput value={cfg.ownerName}
              onChange={e=>setCfg(p=>({...p,ownerName:e.target.value}))} />
          </Field>
          <Field label="UPI ID">
            <TInput value={cfg.ownerUpiId} placeholder="owner@upi"
              onChange={e=>setCfg(p=>({...p,ownerUpiId:e.target.value}))} />
          </Field>
          <Field label="Account Holder Name">
            <TInput value={cfg.ownerAccountHolder}
              onChange={e=>setCfg(p=>({...p,ownerAccountHolder:e.target.value}))} />
          </Field>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <Field label="Bank Name">
              <TInput value={cfg.ownerBankName}
                onChange={e=>setCfg(p=>({...p,ownerBankName:e.target.value}))} />
            </Field>
            <Field label="IFSC Code">
              <TInput value={cfg.ownerIfsc}
                onChange={e=>setCfg(p=>({...p,ownerIfsc:e.target.value}))} />
            </Field>
          </div>
          <Field label="Account Number">
            <TInput value={cfg.ownerAccountNumber}
              onChange={e=>setCfg(p=>({...p,ownerAccountNumber:e.target.value}))} />
          </Field>

          <Divider label="Security" />
          <Field label="Admin Password">
            <TInput value={cfg.adminPassword} type="password"
              onChange={e=>setCfg(p=>({...p,adminPassword:e.target.value}))} />
          </Field>

          <button onClick={save}
            style={{...primaryBtn,background:saved?"#2E7D32":T.mid}}>
            {saved?"✓ Saved!":"Save Configuration"}
          </button>
        </div>
      )}

      {tab==="revenue"&&(
        <div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:20}}>
            {[
              ["Service Fees", fmt(totalServiceFees), T.mid, `${bookings.filter(b=>b.paymentStatus==="paid").length} bookings`],
              ["Subscriptions", fmt(totalSubscriptions), GOLD, `${doctors.filter(d=>d.subscriptionPaid).length} doctors`],
              ["Total Revenue", fmt(totalRevenue), T.dark, "All time"],
              ["Registered Doctors", doctors.length, T.base, `${doctors.filter(d=>d.subscriptionPaid).length} paid`],
            ].map(([l,v,c,s])=>(
              <div key={l} style={{background:"#fff",border:`2px solid ${T.pale}`,
                borderRadius:14,padding:"14px 12px"}}>
                <div style={{fontSize:10,color:"#888",fontWeight:600,textTransform:"uppercase",letterSpacing:.7,marginBottom:4}}>{l}</div>
                <div style={{fontSize:22,fontWeight:700,color:c}}>{v}</div>
                <div style={{fontSize:11,color:"#aaa",marginTop:2}}>{s}</div>
              </div>
            ))}
          </div>

          <div style={{fontWeight:600,fontSize:14,color:T.dark,marginBottom:10}}>Recent Transactions</div>
          {bookings.filter(b=>b.paymentStatus==="paid").length===0&&(
            <div style={{textAlign:"center",color:"#aaa",fontSize:14,padding:"24px",
              background:"#F8F8F5",borderRadius:12}}>No transactions yet</div>
          )}
          {bookings.filter(b=>b.paymentStatus==="paid").reverse().slice(0,20).map(bk=>(
            <div key={bk.id} style={{display:"flex",justifyContent:"space-between",
              alignItems:"center",padding:"11px 14px",background:"#fff",
              border:`1.5px solid ${T.pale}`,borderRadius:10,marginBottom:6}}>
              <div>
                <div style={{fontWeight:600,fontSize:13,color:T.dark}}>{bk.patientName}</div>
                <div style={{fontSize:12,color:"#aaa"}}>{bk.doctorName}</div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontWeight:600,fontSize:13,color:T.mid}}>
                  {fmt((bk.serviceFee||0))} <span style={{fontSize:10,color:"#aaa"}}>service</span>
                </div>
                <div style={{fontSize:11,color:"#aaa"}}>{fmt(bk.consultationFee||0)} consult</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── LANDING ──────────────────────────────────────────────────────────────────
function Landing({ setUserRole, appConfig, setAppConfig, doctors, bookings }) {
  const [adminOpen, setAdminOpen]   = useState(false);
  const [adminPass, setAdminPass]   = useState("");
  const [adminErr,  setAdminErr]    = useState("");
  const [inAdmin,   setInAdmin]     = useState(false);

  const tryAdmin = () => {
    if (adminPass === appConfig.adminPassword) {
      setInAdmin(true); setAdminOpen(false); setAdminPass(""); setAdminErr("");
    } else {
      setAdminErr("Incorrect password");
    }
  };

  if (inAdmin) return (
    <div style={{minHeight:"100vh",background:"#FAFAF9",padding:"0"}}>
      <div style={{background:`linear-gradient(135deg,${T.dark},${T.mid})`,
        padding:"16px 20px",display:"flex",alignItems:"center",gap:10}}>
        <div style={{width:32,height:32,borderRadius:8,background:"rgba(255,255,255,.2)",
          display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>⊕</div>
        <div style={{fontWeight:700,fontSize:16,color:"#fff",flex:1}}>MedQueue Admin</div>
        <button onClick={()=>setInAdmin(false)}
          style={{background:"rgba(255,255,255,.15)",border:"none",borderRadius:8,
            padding:"6px 12px",color:"#fff",fontSize:12,cursor:"pointer"}}>✕ Exit Admin</button>
      </div>
      <div style={{padding:"20px",maxWidth:480,margin:"0 auto"}}>
        <AdminPanel appConfig={appConfig} setAppConfig={setAppConfig}
          doctors={doctors} bookings={bookings} onBack={()=>setInAdmin(false)} />
      </div>
    </div>
  );

  return (
    <div style={{minHeight:"100vh",
      background:`linear-gradient(160deg,${T.dark} 0%,${T.base} 100%)`,
      display:"flex",flexDirection:"column",alignItems:"center",
      justifyContent:"center",padding:"32px 24px",position:"relative"}}>

      {/* admin gear */}
      <button onClick={()=>setAdminOpen(true)}
        style={{position:"absolute",top:18,right:18,background:"rgba(255,255,255,.1)",
          border:"1px solid rgba(255,255,255,.2)",borderRadius:10,padding:"8px 12px",
          color:"rgba(255,255,255,.5)",fontSize:13,cursor:"pointer"}}>⚙ Admin</button>

      <div style={{fontSize:64,textAlign:"center",marginBottom:8}}>⊕</div>
      <div style={{fontWeight:800,fontSize:36,color:"#fff",letterSpacing:-.5}}>MedQueue</div>
      <div style={{fontSize:12,color:"rgba(255,255,255,.45)",letterSpacing:.8,marginBottom:52}}>
        SMART CLINIC TOKEN SYSTEM
      </div>

      <div style={{width:"100%",maxWidth:400,display:"flex",flexDirection:"column",gap:14}}>
        <button onClick={()=>setUserRole("patient")}
          style={{padding:"22px 24px",background:"#fff",border:"none",borderRadius:22,
            cursor:"pointer",display:"flex",alignItems:"center",gap:16,textAlign:"left",
            width:"100%",boxShadow:"0 10px 40px rgba(0,0,0,.2)",transition:"transform .15s"}}
          onMouseEnter={e=>e.currentTarget.style.transform="translateY(-3px)"}
          onMouseLeave={e=>e.currentTarget.style.transform="translateY(0)"}>
          <div style={{width:56,height:56,borderRadius:16,background:T.pale,flexShrink:0,
            display:"flex",alignItems:"center",justifyContent:"center",fontSize:28}}>👤</div>
          <div>
            <div style={{fontWeight:700,fontSize:18,color:T.dark}}>I Am a Patient</div>
            <div style={{fontSize:13,color:"#888",marginTop:3}}>Book appointments & track your token</div>
          </div>
          <div style={{marginLeft:"auto",fontSize:24,color:T.light,flexShrink:0}}>›</div>
        </button>

        <button onClick={()=>setUserRole("doctor")}
          style={{padding:"22px 24px",background:"rgba(255,255,255,.12)",
            border:"2px solid rgba(255,255,255,.22)",borderRadius:22,
            cursor:"pointer",display:"flex",alignItems:"center",gap:16,textAlign:"left",
            width:"100%",transition:"transform .15s"}}
          onMouseEnter={e=>e.currentTarget.style.transform="translateY(-3px)"}
          onMouseLeave={e=>e.currentTarget.style.transform="translateY(0)"}>
          <div style={{width:56,height:56,borderRadius:16,background:"rgba(255,255,255,.15)",flexShrink:0,
            display:"flex",alignItems:"center",justifyContent:"center",fontSize:28}}>🩺</div>
          <div>
            <div style={{fontWeight:700,fontSize:18,color:"#fff"}}>I Am a Doctor / Staff</div>
            <div style={{fontSize:13,color:"rgba(255,255,255,.55)",marginTop:3}}>Manage clinic queue & tokens</div>
          </div>
          <div style={{marginLeft:"auto",fontSize:24,color:"rgba(255,255,255,.4)",flexShrink:0}}>›</div>
        </button>
      </div>

      {/* admin password modal */}
      {adminOpen&&(
        <div style={modalWrap}>
          <div style={{...modalBox,maxWidth:340}}>
            <div style={{fontWeight:700,fontSize:17,color:T.dark,marginBottom:4}}>🔐 Admin Access</div>
            <div style={{fontSize:13,color:"#aaa",marginBottom:18}}>Enter the admin password to continue</div>
            <input type="password" value={adminPass}
              onChange={e=>{setAdminPass(e.target.value);setAdminErr("");}}
              onKeyDown={e=>e.key==="Enter"&&tryAdmin()}
              placeholder="Password"
              style={{width:"100%",padding:"12px",fontSize:15,border:`1.5px solid ${T.pale}`,
                borderRadius:10,boxSizing:"border-box",outline:"none",marginBottom:8}} />
            {adminErr&&<div style={{fontSize:12,color:ERR,marginBottom:8}}>{adminErr}</div>}
            <div style={{display:"flex",gap:8,marginTop:4}}>
              <button onClick={()=>{setAdminOpen(false);setAdminPass("");setAdminErr("");}}
                style={{flex:1,padding:"10px",background:"#f5f5f5",border:"none",
                  borderRadius:9,cursor:"pointer",fontSize:13}}>Cancel</button>
              <button onClick={tryAdmin}
                style={{flex:1,padding:"10px",background:T.mid,color:"#fff",
                  border:"none",borderRadius:9,cursor:"pointer",fontSize:13,fontWeight:600}}>
                Enter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── PATIENT AUTH ─────────────────────────────────────────────────────────────
function PatientAuth({ registeredPatients, setRegisteredPatients, setCurrentPatient, notify }) {
  const blank = { name:"", phone:"", age:"", gender:"" };
  const [tab, setTab]       = useState("register");
  const [form, setForm]     = useState(blank);
  const [errors, setErrors] = useState({});
  const [loginPh, setLoginPh]   = useState("");
  const [loginErr, setLoginErr] = useState("");

  const validate = () => {
    const e = {};
    if (!form.name.trim())        e.name   = "Name is required";
    if (!form.phone.trim())       e.phone  = "Phone number is required";
    else if (!isValidPhone(form.phone)) e.phone = "Enter a valid mobile number (min 10 digits)";
    else if (registeredPatients.some(p=>normalizePhone(p.phone)===normalizePhone(form.phone)))
                                   e.phone  = "This number is already registered. Please login.";
    if (!form.age.trim())         e.age    = "Age is required";
    else if (isNaN(form.age)||Number(form.age)<1||Number(form.age)>999) e.age = "Enter a valid age";
    if (!form.gender)             e.gender = "Please select a gender";
    return e;
  };

  const handleRegister = () => {
    const e = validate(); setErrors(e);
    if (Object.keys(e).length) return;
    const pt = { id:Date.now(), name:form.name.trim(),
      phone:normalizePhone(form.phone), age:Number(form.age), gender:form.gender };
    setRegisteredPatients(prev=>[...prev, pt]);
    setCurrentPatient(pt); setForm(blank); setErrors({});
    notify(`Welcome, ${pt.name}!`);
  };

  const handleLogin = () => {
    setLoginErr("");
    if (!isValidPhone(loginPh)) { setLoginErr("Enter a valid mobile number"); return; }
    const found = registeredPatients.find(p=>p.phone===normalizePhone(loginPh));
    if (!found) { setLoginErr("No account found. Please register."); return; }
    setCurrentPatient(found); notify(`Welcome back, ${found.name}!`);
  };

  return (
    <div>
      <div style={{textAlign:"center",marginBottom:22}}>
        <div style={{fontSize:44,marginBottom:6}}>🏥</div>
        <div style={{fontWeight:700,fontSize:19,color:T.dark}}>Patient Portal</div>
        <div style={{fontSize:13,color:"#888",marginTop:2}}>Register or login to book appointments</div>
      </div>
      <div style={{display:"flex",background:"#F1EFE8",borderRadius:12,padding:3,gap:3,marginBottom:22}}>
        {[["register","New Patient"],["login","Returning Patient"]].map(([t,label])=>(
          <button key={t} onClick={()=>setTab(t)}
            style={{flex:1,padding:"9px 0",border:"none",borderRadius:9,
              background:tab===t?"#fff":"transparent",
              color:tab===t?T.dark:"#888",fontWeight:tab===t?700:400,
              fontSize:13,cursor:"pointer"}}>{label}</button>
        ))}
      </div>
      {tab==="register"?(
        <div style={{display:"flex",flexDirection:"column",gap:16}}>
          <SectionTitle>Create Account</SectionTitle>
          <Field label="Full Name" required error={errors.name}>
            <TInput value={form.name} placeholder="Your full name"
              onChange={e=>setForm(p=>({...p,name:e.target.value}))} />
          </Field>
          <Field label="Mobile Number" required error={errors.phone}>
            <TInput value={form.phone} placeholder="10-digit mobile number" type="tel" maxLength={15}
              onChange={e=>setForm(p=>({...p,phone:e.target.value.replace(/[^\d+\s\-()]/g,"")}))} />
          </Field>
          <Field label="Age" required error={errors.age}>
            <TInput value={form.age} placeholder="Age" type="number"
              onChange={e=>{ if(String(e.target.value).length<=3) setForm(p=>({...p,age:e.target.value})); }} />
          </Field>
          <Field label="Gender" required error={errors.gender}>
            <GenderPicker value={form.gender} onChange={g=>setForm(p=>({...p,gender:g}))} />
          </Field>
          <button onClick={handleRegister} style={primaryBtn}>Register & Continue →</button>
        </div>
      ):(
        <div style={{display:"flex",flexDirection:"column",gap:16}}>
          <SectionTitle>Login</SectionTitle>
          <Field label="Registered Mobile Number" required error={loginErr}>
            <TInput value={loginPh} placeholder="Enter your mobile number" type="tel" maxLength={15}
              onChange={e=>{setLoginErr("");setLoginPh(e.target.value.replace(/[^\d+\s\-()]/g,""));}} />
          </Field>
          <button onClick={handleLogin} style={primaryBtn}>Login →</button>
        </div>
      )}
    </div>
  );
}

// ─── PATIENT VIEW ─────────────────────────────────────────────────────────────
function PatientView({ doctors, bookings, setBookings, appConfig, notify,
  currentPatient, setCurrentPatient, registeredPatients, setRegisteredPatients,
  patientScreen, setPatientScreen, rateId, setRateId, tempStar, setTempStar }) {

  const [payingForDoc, setPayingForDoc] = useState(null);

  const myBookings = bookings.filter(b=>b.patientId===currentPatient?.id);

  const isServed = b => {
    const doc = doctors.find(d=>d.id===b.doctorId);
    return doc && doc.currentToken >= b.token;
  };

  const handleBookAttempt = doc => {
    const free = isFreeRevisit(currentPatient.id, doc, bookings);
    if (free) {
      // free revisit — skip payment
      issueToken(doc, true, 0);
    } else {
      setPayingForDoc(doc);
    }
  };

  const issueToken = (doc, isFree, paidAmount, paymentId) => {
    const token = getNextToken(doc, bookings);
    if (!token) { notify("No slots available!", "err"); return; }
    setBookings(prev=>[...prev, {
      id:Date.now(), doctorId:doc.id, doctorName:doc.name,
      patientId:currentPatient.id, patientName:currentPatient.name,
      token, rating:null,
      paymentStatus: isFree ? "free" : "paid",
      paymentId: paymentId||null,
      consultationFee: doc.consultationFee||0,
      serviceFee: isFree ? 0 : (appConfig.serviceFee||0),
      paidAt: Date.now(),
      isFreeRevisit: isFree,
    }]);
    notify(isFree
      ? `Free revisit! Token #${token} booked with ${doc.name} ✓`
      : `Token #${token} booked with ${doc.name}!`);
    setPayingForDoc(null);
    setPatientScreen("home");
  };

  const submitRating = () => {
    if (!tempStar) return;
    setBookings(prev=>prev.map(b=>b.id===rateId?{...b,rating:tempStar}:b));
    notify("Thank you for your feedback! ⭐");
    setRateId(null); setTempStar(0);
  };

  if (!currentPatient) return (
    <PatientAuth registeredPatients={registeredPatients}
      setRegisteredPatients={setRegisteredPatients}
      setCurrentPatient={setCurrentPatient} notify={notify} />
  );

  // payment modal
  if (payingForDoc) return (
    <PaymentModal doc={payingForDoc} patientName={currentPatient.name}
      appConfig={appConfig}
      onSuccess={paymentId=>issueToken(payingForDoc, false, payingForDoc.consultationFee, paymentId)}
      onCancel={()=>setPayingForDoc(null)} />
  );

  // rating
  if (rateId) {
    const bk = bookings.find(b=>b.id===rateId);
    return (
      <div style={{textAlign:"center",padding:"32px 0"}}>
        <div style={{fontSize:52,marginBottom:8}}>⭐</div>
        <h2 style={{fontSize:20,fontWeight:700,margin:"0 0 4px"}}>Rate Your Visit</h2>
        <p style={{color:"#888",fontSize:14,margin:"0 0 24px"}}>with {bk?.doctorName}</p>
        <div style={{display:"flex",justifyContent:"center",marginBottom:24}}>
          <Stars value={tempStar} onChange={setTempStar} size={40} />
        </div>
        <div style={{display:"flex",gap:10}}>
          <button onClick={()=>{setRateId(null);setTempStar(0);}}
            style={{flex:1,padding:"12px",background:"#f5f5f5",border:"none",borderRadius:10,fontSize:14,cursor:"pointer"}}>Skip</button>
          <button onClick={submitRating} disabled={!tempStar}
            style={{flex:2,padding:"12px",background:tempStar?T.mid:"#ccc",
              color:"#fff",border:"none",borderRadius:10,fontSize:14,fontWeight:600,cursor:tempStar?"pointer":"default"}}>
            Submit
          </button>
        </div>
      </div>
    );
  }

  // book screen
  if (patientScreen==="book") {
    const activeDocs = doctors.filter(d=>d.isActive&&d.subscriptionPaid);
    return (
      <div>
        <BackBtn onClick={()=>setPatientScreen("home")} />
        <h2 style={{fontSize:18,fontWeight:700,margin:"0 0 4px"}}>Available Doctors</h2>
        <p style={{fontSize:13,color:"#888",margin:"0 0 18px"}}>Tap a doctor to book your token</p>
        {activeDocs.length===0&&(
          <p style={{color:"#aaa",textAlign:"center",padding:"32px 0"}}>No doctors available.</p>
        )}
        {activeDocs.map(doc=>{
          const free      = tokensFree(doc,bookings);
          const already   = bookings.some(b=>b.patientId===currentPatient.id&&b.doctorId===doc.id);
          const freeVisit = isFreeRevisit(currentPatient.id, doc, bookings);
          const ratedBk   = bookings.filter(b=>b.doctorId===doc.id&&b.rating);
          const avgR      = ratedBk.length ? (ratedBk.reduce((s,b)=>s+b.rating,0)/ratedBk.length).toFixed(1) : null;
          const total     = (doc.consultationFee||0) + (freeVisit?0:appConfig.serviceFee);
          return (
            <div key={doc.id} style={{background:"#fff",border:`2px solid ${T.pale}`,
              borderRadius:16,padding:"16px",marginBottom:12,
              boxShadow:"0 2px 8px rgba(15,110,86,.05)"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:700,fontSize:16,color:T.dark}}>{doc.name}</div>
                  <div style={{fontSize:12,color:T.mid,fontWeight:600}}>{doc.qualification}</div>
                  <div style={{fontSize:13,color:"#666",marginTop:1}}>{doc.spec}</div>
                  <div style={{fontSize:12,color:"#999",marginTop:2}}>
                    🕐 {doc.start}–{doc.end} · ~{doc.avgMin} min/patient
                  </div>
                  {avgR&&<div style={{fontSize:12,color:"#EF9F27",marginTop:2}}>★ {avgR}</div>}
                </div>
                <div style={{textAlign:"right",flexShrink:0,marginLeft:8}}>
                  <div style={{background:free>5?T.pale:free>0?"#FAEEDA":ERR_BG,
                    color:free>5?T.dark:free>0?"#854F0B":ERR,
                    fontSize:12,fontWeight:600,padding:"4px 10px",borderRadius:20,marginBottom:4}}>
                    {free>0?`${free} slots`:"Full"}
                  </div>
                  <div style={{fontSize:12,color:"#999"}}>Now: #{doc.currentToken}</div>
                </div>
              </div>

              {/* fee row */}
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                background:"#F8F8F5",borderRadius:9,padding:"8px 12px",marginBottom:10}}>
                <div>
                  {freeVisit?(
                    <div style={{display:"flex",alignItems:"center",gap:6}}>
                      <span style={{fontWeight:700,fontSize:15,color:"#2E7D32"}}>FREE REVISIT</span>
                      <span style={{fontSize:11,background:"#E8F5E9",color:"#2E7D32",
                        padding:"2px 8px",borderRadius:10}}>within {doc.freeRevisitDays}d window</span>
                    </div>
                  ):(
                    <div>
                      <span style={{fontWeight:700,fontSize:16,color:T.dark}}>{fmt(doc.consultationFee||0)}</span>
                      <span style={{fontSize:11,color:"#aaa",marginLeft:4}}>
                        +{fmt(appConfig.serviceFee)} service fee
                      </span>
                    </div>
                  )}
                </div>
                {doc.freeRevisitDays>0&&!freeVisit&&(
                  <div style={{fontSize:11,color:"#aaa",textAlign:"right"}}>
                    Free revisit<br/>within {doc.freeRevisitDays} days
                  </div>
                )}
              </div>

              <button onClick={()=>!already&&free>0&&handleBookAttempt(doc)}
                disabled={already||free===0}
                style={{width:"100%",padding:"10px",
                  background:already?T.pale:free===0?"#f0f0f0":T.mid,
                  color:already?T.dark:free===0?"#999":"#fff",
                  border:"none",borderRadius:9,fontSize:14,fontWeight:600,
                  cursor:already||free===0?"default":"pointer"}}>
                {already?"✓ Already Booked":free===0?"No slots available"
                  :freeVisit?"Book (Free Revisit) →":"Pay & Book →"}
              </button>
            </div>
          );
        })}
      </div>
    );
  }

  // home
  return (
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:22}}>
        <div>
          <h2 style={{margin:0,fontSize:18,fontWeight:700}}>Hello, {currentPatient.name} 👋</h2>
          <div style={{fontSize:12,color:"#999",marginTop:2}}>
            {currentPatient.age} yrs · {currentPatient.gender} · 📞 {currentPatient.phone}
          </div>
        </div>
        <button onClick={()=>setCurrentPatient(null)}
          style={{background:"none",border:"1px solid #D3D1C7",borderRadius:8,
            padding:"6px 12px",fontSize:12,cursor:"pointer",color:"#666"}}>Logout</button>
      </div>

      {myBookings.length===0?(
        <div style={{textAlign:"center",padding:"40px 20px"}}>
          <div style={{fontSize:64,marginBottom:14}}>🏥</div>
          <p style={{color:"#888",marginBottom:28,fontSize:15}}>No appointments booked yet</p>
          <button onClick={()=>setPatientScreen("book")} style={primaryBtn}>+ Book a Doctor</button>
        </div>
      ):(
        <div>
          {myBookings.map(bk=>{
            const doc = doctors.find(d=>d.id===bk.doctorId);
            if (!doc) return null;
            const served = isServed(bk);
            const ahead  = bk.token - doc.currentToken;
            return (
              <div key={bk.id} style={{background:"#fff",
                border:`2px solid ${served?T.light:T.pale}`,
                borderRadius:18,padding:"20px",marginBottom:16,
                boxShadow:"0 4px 16px rgba(15,110,86,.07)"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
                  <div>
                    <div style={{fontWeight:700,fontSize:16,color:T.dark}}>{doc.name}</div>
                    <div style={{fontSize:12,color:T.mid,fontWeight:600}}>{doc.qualification}</div>
                    <div style={{fontSize:13,color:"#666"}}>{doc.spec}</div>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4}}>
                    <div style={{background:served?T.pale:"#FAEEDA",
                      color:served?"#085041":"#854F0B",
                      fontSize:12,fontWeight:700,padding:"5px 12px",borderRadius:20}}>
                      {served?"✓ Served":"Waiting"}
                    </div>
                    {bk.isFreeRevisit?(
                      <div style={{background:"#E8F5E9",color:"#2E7D32",
                        fontSize:11,fontWeight:600,padding:"3px 8px",borderRadius:10}}>
                        FREE REVISIT
                      </div>
                    ):(
                      <div style={{fontSize:11,color:"#aaa"}}>{fmt(bk.consultationFee||0)} paid</div>
                    )}
                  </div>
                </div>
                <div style={{display:"flex",gap:10,marginBottom:12}}>
                  <StatBox label="Your Token" value={`#${bk.token}`} />
                  <StatBox label="Now Serving" value={`#${doc.currentToken}`} color={T.base} />
                </div>
                {!served&&(
                  <div style={{background:ahead<=0?"#E1F5EE":"#FAEEDA",borderRadius:10,
                    padding:"11px",textAlign:"center",marginBottom:10}}>
                    <span style={{fontSize:13,color:ahead<=0?T.dark:"#854F0B",fontWeight:500}}>
                      {ahead<=0?"🔔 It's your turn now! Please proceed."
                        :`⏳ ${getWaitTime(doc,bk.token)} · ${ahead} patient${ahead>1?"s":""} ahead`}
                    </span>
                  </div>
                )}
                {served&&!bk.rating&&(
                  <button onClick={()=>{setRateId(bk.id);setTempStar(0);}}
                    style={{width:"100%",padding:"11px",background:"#EF9F27",
                      color:"#fff",border:"none",borderRadius:10,fontSize:14,fontWeight:600,cursor:"pointer"}}>
                    ⭐ Rate Your Experience
                  </button>
                )}
                {bk.rating&&(
                  <div style={{textAlign:"center"}}>
                    <Stars value={bk.rating} readonly />
                    <div style={{fontSize:12,color:"#aaa",marginTop:4}}>Your rating</div>
                  </div>
                )}
              </div>
            );
          })}
          <button onClick={()=>setPatientScreen("book")}
            style={{width:"100%",padding:"13px",background:"transparent",
              color:T.mid,border:`2px solid ${T.mid}`,borderRadius:12,
              fontSize:15,fontWeight:600,cursor:"pointer",marginTop:4}}>
            + Book Another Doctor
          </button>
        </div>
      )}
    </div>
  );
}

// ─── RECEPTIONIST VIEW ────────────────────────────────────────────────────────
function ReceptionistView({ doc, bookings, setBookings,
  registeredPatients, setRegisteredPatients, notify, onBack }) {

  const [walkinOpen, setWalkinOpen] = useState(false);
  const blank = { name:"", phone:"", age:"", gender:"" };
  const [form, setForm]     = useState(blank);
  const [errors, setErrors] = useState({});

  const isPatientMode = doc.receptionistMode === "patient";
  const docBk    = bookings.filter(b=>b.doctorId===doc.id).sort((a,b)=>a.token-b.token);
  const upcoming = docBk.filter(b=>b.token>doc.currentToken);
  const servedBk = docBk.filter(b=>b.token<=doc.currentToken);

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Name is required";
    if (isPatientMode) {
      if (!form.phone.trim()) e.phone = "Phone is required";
      else if (!isValidPhone(form.phone)) e.phone = "Enter a valid mobile number";
      else if (registeredPatients.some(p=>normalizePhone(p.phone)===normalizePhone(form.phone)))
        e.phone = "This number is already registered";
    }
    if (!form.age.trim()) e.age = "Age is required";
    else if (isNaN(form.age)||Number(form.age)<1||Number(form.age)>999) e.age = "Enter a valid age";
    if (!form.gender) e.gender = "Please select a gender";
    return e;
  };

  const addWalkin = () => {
    const e = validate(); setErrors(e);
    if (Object.keys(e).length) return;
    const token = getNextToken(doc, bookings);
    if (!token) { notify("No slots available!", "err"); return; }
    const patientId = Date.now();
    if (isPatientMode) {
      setRegisteredPatients(prev=>[...prev,{
        id:patientId, name:form.name.trim(),
        phone:normalizePhone(form.phone), age:Number(form.age), gender:form.gender
      }]);
    }
    setBookings(prev=>[...prev,{
      id:patientId+1, doctorId:doc.id, doctorName:doc.name,
      patientId, patientName:form.name.trim(),
      phone:isPatientMode?normalizePhone(form.phone):(form.phone||""),
      age:form.age, gender:form.gender,
      token, rating:null, walkIn:true,
      paymentStatus:"paid", paidAt:Date.now(),
      consultationFee:doc.consultationFee||0, serviceFee:0, isFreeRevisit:false,
    }]);
    notify(`Walk-in Token #${token} issued for ${form.name.trim()}!`);
    setForm(blank); setErrors({}); setWalkinOpen(false);
  };

  if (walkinOpen) return (
    <div>
      <BackBtn onClick={()=>{setWalkinOpen(false);setErrors({});setForm(blank);}} label="← Back to Queue" />
      <div style={{fontWeight:700,fontSize:18,color:T.dark,marginBottom:2}}>Add Walk-in Patient</div>
      <div style={{fontSize:13,color:"#888",marginBottom:4}}>{doc.name}</div>
      <div style={{display:"inline-block",fontSize:11,fontWeight:600,
        background:isPatientMode?T.pale:"#FFF3E0",color:isPatientMode?T.dark:"#7A4500",
        padding:"3px 10px",borderRadius:20,marginBottom:20}}>
        {isPatientMode?"📱 Patient Number Mode":"📋 Common Number Mode"}
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:16}}>
        <Field label="Patient Name" required error={errors.name}>
          <TInput value={form.name} placeholder="Full name"
            onChange={e=>setForm(p=>({...p,name:e.target.value}))} />
        </Field>
        <Field label={isPatientMode?"Mobile Number":"Contact / Reference"}
          required={isPatientMode} error={errors.phone}
          note={!isPatientMode?"Free text — any reference, no validation":undefined}>
          <TInput value={form.phone}
            placeholder={isPatientMode?"10-digit mobile number":"Any reference (optional)"}
            type={isPatientMode?"tel":"text"} maxLength={isPatientMode?15:undefined}
            onChange={e=>{setErrors(p=>({...p,phone:undefined}));
              setForm(p=>({...p,phone:isPatientMode?e.target.value.replace(/[^\d+\s\-()]/g,""):e.target.value}));}} />
        </Field>
        <Field label="Age" required error={errors.age}>
          <TInput value={form.age} placeholder="Age" type="number"
            onChange={e=>{if(String(e.target.value).length<=3)setForm(p=>({...p,age:e.target.value}));}} />
        </Field>
        <Field label="Gender" required error={errors.gender}>
          <GenderPicker value={form.gender} onChange={g=>setForm(p=>({...p,gender:g}))} />
        </Field>
        <button onClick={addWalkin} style={primaryBtn}>Issue Token</button>
      </div>
    </div>
  );

  return (
    <div>
      <BackBtn onClick={onBack} label="← Back to Doctor Panel" />
      <div style={{background:`linear-gradient(135deg,${T.dark},${T.mid})`,
        borderRadius:18,padding:"20px",color:"#fff",marginBottom:18}}>
        <div style={{fontSize:10,opacity:.5,letterSpacing:.9,textTransform:"uppercase",marginBottom:4}}>Receptionist View</div>
        <div style={{fontWeight:700,fontSize:18}}>{doc.name}</div>
        <div style={{fontSize:13,opacity:.7,marginTop:1}}>{doc.qualification} · {doc.spec}</div>
        <div style={{display:"flex",marginTop:16}}>
          {[["Now Serving","#"+doc.currentToken],["Waiting",upcoming.length],["Free Slots",tokensFree(doc,bookings)]].map(([l,v],i)=>(
            <div key={l} style={{flex:1,textAlign:"center",borderLeft:i>0?"1px solid rgba(255,255,255,.2)":undefined}}>
              <div style={{fontSize:24,fontWeight:800}}>{v}</div>
              <div style={{fontSize:10,opacity:.5,textTransform:"uppercase",letterSpacing:.6}}>{l}</div>
            </div>
          ))}
        </div>
      </div>
      <button onClick={()=>setWalkinOpen(true)} style={{...primaryBtn,marginBottom:20}}>
        + Add Walk-in Patient
      </button>
      <div style={{fontWeight:600,fontSize:14,color:T.dark,marginBottom:10}}>Upcoming Queue ({upcoming.length})</div>
      {upcoming.length===0&&(
        <div style={{textAlign:"center",color:"#aaa",fontSize:14,padding:"20px",
          background:"#F8F8F5",borderRadius:12,marginBottom:16}}>No patients waiting</div>
      )}
      {upcoming.map((bk,i)=>(
        <div key={bk.id} style={{display:"flex",alignItems:"center",gap:12,
          background:i===0?"#E1F5EE":"#fff",
          border:`1.5px solid ${i===0?T.light:T.pale}`,
          borderRadius:12,padding:"12px 14px",marginBottom:8}}>
          <div style={{width:44,height:44,borderRadius:10,flexShrink:0,
            background:i===0?T.mid:T.pale,color:i===0?"#fff":T.dark,
            display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,fontSize:16}}>
            #{bk.token}
          </div>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontWeight:600,fontSize:14,color:T.dark}}>
              {bk.patientName}
              {bk.walkIn&&<span style={{fontSize:11,color:"#aaa",fontWeight:400,marginLeft:6}}>(walk-in)</span>}
              {bk.isFreeRevisit&&<span style={{fontSize:11,color:"#2E7D32",fontWeight:600,marginLeft:6}}>FREE</span>}
            </div>
            {bk.phone&&<div style={{fontSize:12,color:"#999",marginTop:1}}>📞 {bk.phone}</div>}
          </div>
          <div style={{flexShrink:0,textAlign:"right"}}>
            {i===0?<div style={{fontSize:11,fontWeight:700,color:T.mid,background:T.pale,padding:"4px 8px",borderRadius:8}}>NEXT</div>
              :<div style={{fontSize:12,color:"#aaa"}}>{getWaitTime(doc,bk.token)}</div>}
          </div>
        </div>
      ))}
      {servedBk.length>0&&(
        <>
          <div style={{fontWeight:600,fontSize:14,color:"#aaa",marginTop:18,marginBottom:10}}>
            Served ({servedBk.length})
          </div>
          {servedBk.map(bk=>(
            <div key={bk.id} style={{display:"flex",alignItems:"center",gap:12,
              background:"#F8F8F5",border:"1.5px solid #EFEFEF",
              borderRadius:12,padding:"10px 14px",marginBottom:6,opacity:.65}}>
              <div style={{width:36,height:36,borderRadius:8,background:"#E8E8E8",flexShrink:0,
                display:"flex",alignItems:"center",justifyContent:"center",
                fontWeight:700,fontSize:13,color:"#999"}}>#{bk.token}</div>
              <div>
                <div style={{fontWeight:500,fontSize:13,color:"#777"}}>{bk.patientName}</div>
                {bk.phone&&<div style={{fontSize:11,color:"#bbb"}}>📞 {bk.phone}</div>}
              </div>
              <div style={{marginLeft:"auto",fontSize:11,color:"#aaa"}}>✓</div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// ─── DOCTOR REGISTRATION FORM ─────────────────────────────────────────────────
function DoctorRegForm({ doctors, appConfig, onSave, onBack }) {
  const blank = {
    name:"", qualification:QUALIFICATIONS[0], qualOther:"",
    phone:"", spec:SPECIALIZATIONS[0], start:"09:00", end:"13:00",
    tokens:20, avgMin:10, certNumber:"",
    consultationFee:"", freeRevisitDays:7,
    upiId:"", accountHolder:"", bankName:"", accountNumber:"", ifscCode:""
  };
  const [form, setForm]     = useState(blank);
  const [errors, setErrors] = useState({});
  const [section, setSection] = useState("basic"); // basic | payment

  const f = k => e => setForm(p=>({...p,[k]:e.target.value}));

  const validate = () => {
    const e = {};
    if (!form.name.trim())             e.name           = "Doctor name is required";
    if (form.qualification==="Others"&&!form.qualOther.trim())
                                        e.qualOther      = "Please type your qualification";
    if (!form.phone.trim())            e.phone          = "Phone number is required";
    else if (!isValidPhone(form.phone))  e.phone          = "Enter a valid mobile number";
    else if (doctors.some(d=>normalizePhone(d.phone)===normalizePhone(form.phone)))
                                        e.phone          = "Already registered with this number";
    if (!form.consultationFee||Number(form.consultationFee)<1)
                                        e.consultationFee= "Consultation fee is required";
    return e;
  };

  const handleSave = () => {
    const e = validate(); setErrors(e);
    if (Object.keys(e).length) {
      // if basic section has errors, show that section
      if (e.name||e.qualOther||e.phone||e.consultationFee) setSection("basic");
      return;
    }
    const qual = form.qualification==="Others" ? form.qualOther.trim() : form.qualification;
    onSave({
      name:form.name.trim(), qualification:qual,
      phone:normalizePhone(form.phone), spec:form.spec,
      start:form.start, end:form.end,
      totalTokens:parseInt(form.tokens)||20,
      avgMin:parseInt(form.avgMin)||10,
      certNumber:form.certNumber.trim(),
      consultationFee:Number(form.consultationFee)||0,
      freeRevisitDays:Number(form.freeRevisitDays)||0,
      upiId:form.upiId.trim(),
      accountHolder:form.accountHolder.trim(),
      bankName:form.bankName.trim(),
      accountNumber:form.accountNumber.trim(),
      ifscCode:form.ifscCode.trim(),
    });
  };

  return (
    <div>
      <BackBtn onClick={onBack} />
      <SectionTitle>Doctor Registration</SectionTitle>

      {/* section tabs */}
      <div style={{display:"flex",background:"#F1EFE8",borderRadius:10,padding:3,gap:3,marginBottom:22}}>
        {[["basic","👤 Profile & Schedule"],["payment","💳 Fees & Payment"]].map(([s,l])=>(
          <button key={s} onClick={()=>setSection(s)}
            style={{flex:1,padding:"9px 0",border:"none",borderRadius:8,
              background:section===s?"#fff":"transparent",
              color:section===s?T.dark:"#888",fontWeight:section===s?700:400,
              fontSize:12,cursor:"pointer"}}>{l}</button>
        ))}
      </div>

      {section==="basic"&&(
        <div style={{display:"flex",flexDirection:"column",gap:16}}>
          <Field label="Full Name" required error={errors.name}>
            <TInput value={form.name} placeholder="Dr. Full Name" onChange={f("name")} />
          </Field>
          <Field label="Qualification" required error={errors.qualOther}>
            <TSelect value={form.qualification}
              onChange={e=>setForm(p=>({...p,qualification:e.target.value,qualOther:""}))}>
              {QUALIFICATIONS.map(q=><option key={q}>{q}</option>)}
            </TSelect>
            {form.qualification==="Others"&&(
              <div style={{marginTop:8}}>
                <TInput value={form.qualOther} placeholder="Type your qualification (e.g. FRCS, FRCR…)"
                  onChange={f("qualOther")} />
              </div>
            )}
          </Field>
          <Field label="Mobile Number" required error={errors.phone}>
            <TInput value={form.phone} placeholder="Doctor's mobile number" type="tel" maxLength={15}
              onChange={e=>{setErrors(p=>({...p,phone:undefined}));
                setForm(p=>({...p,phone:e.target.value.replace(/[^\d+\s\-()]/g,"")}))} } />
          </Field>
          <Field label="Specialization" required>
            <TSelect value={form.spec} onChange={f("spec")}>
              {SPECIALIZATIONS.map(s=><option key={s}>{s}</option>)}
            </TSelect>
          </Field>
          <Field label="Membership / Certificate No." note="Optional">
            <TInput value={form.certNumber} placeholder="e.g. KMC-12345" onChange={f("certNumber")} />
          </Field>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <Field label="Start Time" required><TInput value={form.start} type="time" onChange={f("start")} /></Field>
            <Field label="End Time" required><TInput value={form.end} type="time" onChange={f("end")} /></Field>
            <Field label="Total Tokens / Day" required><TInput value={form.tokens} type="number" onChange={f("tokens")} /></Field>
            <Field label="Avg Min / Patient" required><TInput value={form.avgMin} type="number" onChange={f("avgMin")} /></Field>
          </div>
          <button onClick={()=>setSection("payment")}
            style={{...primaryBtn,background:T.base}}>Next: Fees & Payment →</button>
        </div>
      )}

      {section==="payment"&&(
        <div style={{display:"flex",flexDirection:"column",gap:16}}>
          <div style={{background:GOLD_BG,borderRadius:12,padding:"12px 16px",
            border:`1.5px solid #E6D088`,marginBottom:4}}>
            <div style={{fontWeight:700,fontSize:14,color:GOLD,marginBottom:4}}>💰 Consultation Fee</div>
            <div style={{fontSize:13,color:"#7A6010"}}>
              Patients will pay this amount + {fmt(0)} service fee when booking.
              You can update this anytime.
            </div>
          </div>

          <Field label="Consultation Fee (₹)" required error={errors.consultationFee}>
            <TInput value={form.consultationFee} placeholder="e.g. 300" type="number" prefix="₹"
              onChange={f("consultationFee")} />
          </Field>

          <Field label="Free Revisit Window (Days)"
            note="Patients who return within this many days from last visit pay no fee again (0 = disabled)">
            <TInput value={form.freeRevisitDays} placeholder="e.g. 7" type="number"
              onChange={f("freeRevisitDays")} />
          </Field>

          <Divider label="UPI / QR Payment" />
          <Field label="UPI ID" note="Patients will scan QR or pay to this UPI ID">
            <TInput value={form.upiId} placeholder="yourname@upi" onChange={f("upiId")} />
          </Field>
          {form.upiId&&(
            <div style={{textAlign:"center",padding:"12px",background:"#F8F8F5",borderRadius:12}}>
              <div style={{fontSize:12,color:"#aaa",marginBottom:8}}>Your payment QR preview</div>
              <img src={upiQr(form.upiId, form.name||"Doctor", form.consultationFee||0)}
                alt="QR Preview" style={{width:120,height:120,borderRadius:8,
                  border:`1.5px solid ${T.pale}`,padding:4,background:"#fff"}} />
            </div>
          )}

          <Divider label="Bank Account" />
          <Field label="Account Holder Name">
            <TInput value={form.accountHolder} placeholder="Name on account" onChange={f("accountHolder")} />
          </Field>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <Field label="Bank Name">
              <TInput value={form.bankName} placeholder="e.g. SBI" onChange={f("bankName")} />
            </Field>
            <Field label="IFSC Code">
              <TInput value={form.ifscCode} placeholder="SBIN0001234" onChange={f("ifscCode")} />
            </Field>
          </div>
          <Field label="Account Number">
            <TInput value={form.accountNumber} placeholder="Account number" type="password" onChange={f("accountNumber")} />
          </Field>

          <button onClick={handleSave} style={primaryBtn}>
            Register & Pay Subscription Fee →
          </button>
        </div>
      )}
    </div>
  );
}

// ─── RECEPTIONIST SETUP ───────────────────────────────────────────────────────
function ReceptionistSetup({ doc, onEnable, onSkip }) {
  return (
    <div>
      <div style={{textAlign:"center",marginBottom:24}}>
        <div style={{fontSize:52,marginBottom:10}}>🗄️</div>
        <div style={{fontWeight:700,fontSize:18,color:T.dark,marginBottom:8}}>Enable Receptionist View?</div>
        <div style={{fontSize:14,color:"#666",lineHeight:1.6}}>
          Add a receptionist portal for <strong>{doc.name}</strong>?
          The receptionist can view the queue and add walk-in patients.
        </div>
      </div>
      <div style={{background:T.pale,borderRadius:14,padding:"16px",marginBottom:16}}>
        <div style={{fontWeight:600,fontSize:13,color:T.dark,marginBottom:12}}>Walk-in phone number mode:</div>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          {[
            ["patient","📱 Patient Number Mode","Each walk-in requires a unique valid mobile number. No duplicates — same as patient registration."],
            ["common","📋 Common Number Mode","Phone field is free text. Any reference, name, or number. Duplicates allowed, no validation."],
          ].map(([mode,title,desc])=>(
            <button key={mode} onClick={()=>onEnable(mode)}
              style={{padding:"16px",background:"#fff",border:`2px solid ${T.pale}`,
                borderRadius:12,cursor:"pointer",textAlign:"left",width:"100%"}}>
              <div style={{fontWeight:700,fontSize:14,color:T.dark,marginBottom:4}}>{title}</div>
              <div style={{fontSize:12,color:"#666",lineHeight:1.5}}>{desc}</div>
            </button>
          ))}
        </div>
      </div>
      <button onClick={onSkip}
        style={{width:"100%",padding:"12px",background:"transparent",
          border:"1px solid #D3D1C7",borderRadius:10,fontSize:14,cursor:"pointer",color:"#888"}}>
        Skip — No Receptionist View
      </button>
    </div>
  );
}

// ─── DOCTOR VIEW ──────────────────────────────────────────────────────────────
function DoctorView({ doctors, setDoctors, bookings, setBookings,
  registeredPatients, setRegisteredPatients, appConfig, notify }) {

  const [screen, setScreen]         = useState("home");
  const [pendingDocId, setPending]  = useState(null);
  const [receptDocId, setReceptId]  = useState(null);
  const [editId, setEditId]         = useState(null);
  const [availForm, setAvailForm]   = useState({});
  const [payEditId, setPayEditId]   = useState(null);
  const [payForm, setPayForm]       = useState({});

  const advance = id =>
    setDoctors(prev=>prev.map(d=>d.id!==id?d:{...d,currentToken:Math.min(d.currentToken+1,d.totalTokens)}));

  const saveAvail = id => {
    setDoctors(prev=>prev.map(d=>d.id!==id?d:{
      ...d, start:availForm.start, end:availForm.end,
      totalTokens:parseInt(availForm.tokens)||d.totalTokens,
      avgMin:parseInt(availForm.avgMin)||d.avgMin,
      consultationFee:Number(availForm.consultationFee)||d.consultationFee,
      freeRevisitDays:Number(availForm.freeRevisitDays),
    }));
    setEditId(null); notify("Settings updated!");
  };

  const savePayment = id => {
    setDoctors(prev=>prev.map(d=>d.id!==id?d:{
      ...d, upiId:payForm.upiId, accountHolder:payForm.accountHolder,
      bankName:payForm.bankName, accountNumber:payForm.accountNumber, ifscCode:payForm.ifscCode,
    }));
    setPayEditId(null); notify("Payment details updated!");
  };

  if (screen==="receptionist"&&receptDocId) {
    const doc = doctors.find(d=>d.id===receptDocId);
    if (!doc) { setScreen("home"); return null; }
    return <ReceptionistView doc={doc} bookings={bookings} setBookings={setBookings}
      registeredPatients={registeredPatients} setRegisteredPatients={setRegisteredPatients}
      notify={notify} onBack={()=>{setScreen("home");setReceptId(null);}} />;
  }

  if (screen==="post-register"&&pendingDocId) {
    const doc = doctors.find(d=>d.id===pendingDocId);
    return <ReceptionistSetup doc={doc}
      onEnable={mode=>{
        setDoctors(prev=>prev.map(d=>d.id===pendingDocId
          ?{...d,receptionistEnabled:true,receptionistMode:mode}:d));
        setPending(null); setScreen("home"); notify("Receptionist view enabled!");
      }}
      onSkip={()=>{setPending(null);setScreen("home");}} />;
  }

  if (screen==="subscription"&&pendingDocId) {
    const doc = doctors.find(d=>d.id===pendingDocId);
    return <SubscriptionPayment doc={doc} appConfig={appConfig}
      onSuccess={()=>{
        setDoctors(prev=>prev.map(d=>d.id===pendingDocId?{...d,subscriptionPaid:true}:d));
        setScreen("post-register");
        notify("Subscription activated!");
      }}
      onSkip={()=>{ setScreen("post-register"); }} />;
  }

  if (screen==="register") return (
    <DoctorRegForm doctors={doctors} appConfig={appConfig}
      onBack={()=>setScreen("home")}
      onSave={data=>{
        const newDoc = { id:Date.now(), ...data, currentToken:0,
          receptionistEnabled:false, receptionistMode:null,
          subscriptionPaid:false, isActive:true };
        setDoctors(prev=>[...prev, newDoc]);
        setPending(newDoc.id);
        setScreen("subscription");
        notify(`${newDoc.name} registered! Please pay subscription.`);
      }} />
  );

  // home
  return (
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
        <div>
          <h2 style={{margin:0,fontSize:18,fontWeight:700}}>Doctor Panel</h2>
          <p style={{margin:"2px 0 0",fontSize:13,color:"#888"}}>{doctors.length} doctor{doctors.length!==1?"s":""} registered</p>
        </div>
        <button onClick={()=>setScreen("register")}
          style={{padding:"9px 16px",background:T.mid,color:"#fff",
            border:"none",borderRadius:9,fontSize:13,fontWeight:600,cursor:"pointer"}}>
          + Register
        </button>
      </div>

      {doctors.length===0&&(
        <div style={{textAlign:"center",padding:"40px 20px"}}>
          <div style={{fontSize:56}}>🩺</div>
          <p style={{color:"#aaa",margin:"12px 0 20px"}}>No doctors registered yet</p>
          <button onClick={()=>setScreen("register")} style={primaryBtn}>Register First Doctor</button>
        </div>
      )}

      {doctors.map(doc=>{
        const docBk   = bookings.filter(b=>b.doctorId===doc.id);
        const ratedBk = docBk.filter(b=>b.rating);
        const avgR    = ratedBk.length ? (ratedBk.reduce((s,b)=>s+b.rating,0)/ratedBk.length).toFixed(1) : null;
        const free    = tokensFree(doc,bookings);
        const totalEarned = docBk.filter(b=>b.paymentStatus==="paid").reduce((s,b)=>s+(b.consultationFee||0),0);

        return (
          <div key={doc.id} style={{background:"#fff",border:`2px solid ${T.pale}`,
            borderRadius:18,padding:"18px",marginBottom:16,
            boxShadow:"0 2px 12px rgba(15,110,86,.06)"}}>

            {!doc.subscriptionPaid&&(
              <div style={{background:GOLD_BG,borderRadius:10,padding:"10px 14px",
                marginBottom:14,border:`1.5px solid #E6D088`,
                display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <div>
                  <div style={{fontWeight:600,fontSize:13,color:GOLD}}>⚠️ Subscription Pending</div>
                  <div style={{fontSize:12,color:"#7A6010"}}>Pay to activate patient bookings</div>
                </div>
                <button onClick={()=>{setPending(doc.id);setScreen("subscription");}}
                  style={{padding:"7px 14px",background:GOLD,color:"#fff",
                    border:"none",borderRadius:8,fontSize:12,fontWeight:600,cursor:"pointer"}}>
                  Pay Now
                </button>
              </div>
            )}

            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontWeight:700,fontSize:16,color:T.dark}}>{doc.name}</div>
                <div style={{fontSize:12,color:T.mid,fontWeight:600}}>{doc.qualification}</div>
                <div style={{fontSize:13,color:"#666"}}>{doc.spec}</div>
                <div style={{fontSize:12,color:"#999",marginTop:1}}>
                  📞 {doc.phone} · {doc.start}–{doc.end} · ~{doc.avgMin} min
                </div>
                {doc.certNumber&&<div style={{fontSize:11,color:"#aaa",marginTop:1}}>🪪 {doc.certNumber}</div>}
                {avgR&&<div style={{fontSize:12,color:"#EF9F27",marginTop:2}}>★ {avgR} · {ratedBk.length} review{ratedBk.length>1?"s":""}</div>}
              </div>
              <div style={{textAlign:"right",flexShrink:0,marginLeft:8}}>
                <div style={{background:free>5?T.pale:free>0?"#FAEEDA":ERR_BG,
                  color:free>5?T.dark:free>0?"#854F0B":ERR,
                  fontSize:12,fontWeight:600,padding:"4px 10px",borderRadius:20,marginBottom:4}}>
                  {free>0?`${free} free`:"Full"}
                </div>
                <div style={{fontSize:12,color:"#aaa"}}>{docBk.length}/{doc.totalTokens}</div>
              </div>
            </div>

            {/* fee + earnings summary */}
            <div style={{display:"flex",gap:8,marginBottom:14}}>
              <div style={{flex:1,background:GOLD_BG,borderRadius:10,padding:"10px",textAlign:"center",border:`1px solid #E6D088`}}>
                <div style={{fontSize:10,color:GOLD,fontWeight:700,textTransform:"uppercase",letterSpacing:.6}}>Consult Fee</div>
                <div style={{fontWeight:700,fontSize:18,color:GOLD}}>{fmt(doc.consultationFee||0)}</div>
              </div>
              <div style={{flex:1,background:T.pale,borderRadius:10,padding:"10px",textAlign:"center"}}>
                <div style={{fontSize:10,color:T.mid,fontWeight:700,textTransform:"uppercase",letterSpacing:.6}}>Free Revisit</div>
                <div style={{fontWeight:700,fontSize:18,color:T.dark}}>
                  {doc.freeRevisitDays>0?`${doc.freeRevisitDays} days`:"Off"}
                </div>
              </div>
              <div style={{flex:1,background:"#F1EFE8",borderRadius:10,padding:"10px",textAlign:"center"}}>
                <div style={{fontSize:10,color:"#888",fontWeight:700,textTransform:"uppercase",letterSpacing:.6}}>Earned</div>
                <div style={{fontWeight:700,fontSize:18,color:T.base}}>{fmt(totalEarned)}</div>
              </div>
            </div>

            {/* advance token */}
            <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:14}}>
              <div style={{flex:1,background:T.pale,borderRadius:12,padding:"14px 8px",textAlign:"center"}}>
                <div style={{fontSize:10,color:T.mid,fontWeight:700,textTransform:"uppercase",letterSpacing:.8,marginBottom:4}}>Now Serving</div>
                <div style={{fontSize:32,fontWeight:800,color:T.dark}}>#{doc.currentToken}</div>
              </div>
              <button onClick={()=>doc.currentToken<doc.totalTokens&&advance(doc.id)}
                disabled={doc.currentToken>=doc.totalTokens}
                title="Call next patient"
                style={{width:62,height:62,borderRadius:"50%",flexShrink:0,
                  background:doc.currentToken>=doc.totalTokens?"#f0f0f0":T.mid,
                  color:doc.currentToken>=doc.totalTokens?"#bbb":"#fff",
                  border:"none",fontSize:32,cursor:doc.currentToken>=doc.totalTokens?"default":"pointer",
                  display:"flex",alignItems:"center",justifyContent:"center",
                  transition:"transform .1s",userSelect:"none"}}
                onMouseDown={e=>{if(doc.currentToken<doc.totalTokens)e.currentTarget.style.transform="scale(0.9)"}}
                onMouseUp={e=>e.currentTarget.style.transform="scale(1)"}
                onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}>›</button>
              <div style={{flex:1,background:"#F1EFE8",borderRadius:12,padding:"14px 8px",textAlign:"center"}}>
                <div style={{fontSize:10,color:"#888",fontWeight:700,textTransform:"uppercase",letterSpacing:.8,marginBottom:4}}>Remaining</div>
                <div style={{fontSize:32,fontWeight:800,color:"#444"}}>{doc.totalTokens-doc.currentToken}</div>
              </div>
            </div>

            {/* up next preview */}
            {docBk.filter(b=>b.token>doc.currentToken).length>0&&(
              <div style={{background:"#F1EFE8",borderRadius:9,padding:"9px 12px",marginBottom:10,fontSize:13,color:"#555"}}>
                <strong style={{color:T.dark}}>Up next: </strong>
                {docBk.filter(b=>b.token>doc.currentToken).sort((a,b)=>a.token-b.token)
                  .slice(0,3).map(b=>`#${b.token} ${b.patientName}`).join(" · ")}
                {docBk.filter(b=>b.token>doc.currentToken).length>3&&
                  ` · +${docBk.filter(b=>b.token>doc.currentToken).length-3} more`}
              </div>
            )}

            {/* receptionist button */}
            {doc.receptionistEnabled&&(
              <button onClick={()=>{setReceptId(doc.id);setScreen("receptionist");}}
                style={{width:"100%",padding:"10px",background:T.pale,
                  color:T.dark,border:`1.5px solid ${T.light}`,borderRadius:9,
                  fontSize:13,fontWeight:600,cursor:"pointer",marginBottom:8,
                  display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
                🗄️ Receptionist View
                <span style={{fontSize:11,background:T.mid,color:"#fff",
                  padding:"2px 8px",borderRadius:10}}>
                  {doc.receptionistMode==="patient"?"Patient No.":"Common No."}
                </span>
              </button>
            )}

            {/* edit availability / fee */}
            {editId===doc.id?(
              <div style={{background:"#F1EFE8",borderRadius:12,padding:14,marginBottom:8}}>
                <div style={{fontWeight:600,fontSize:13,color:T.dark,marginBottom:12}}>Edit Schedule & Fees</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12}}>
                  {[["start","Start","time"],["end","End","time"],
                    ["tokens","Total Tokens","number"],["avgMin","Avg Min","number"],
                    ["consultationFee","Consult Fee (₹)","number"],["freeRevisitDays","Free Revisit (days)","number"]].map(([k,label,type])=>(
                    <div key={k}>
                      <label style={{fontSize:12,color:"#666",display:"block",marginBottom:4}}>{label}</label>
                      <input type={type} value={availForm[k]||""}
                        onChange={e=>setAvailForm(p=>({...p,[k]:e.target.value}))}
                        style={{width:"100%",padding:"8px",fontSize:14,border:"1px solid #D3D1C7",borderRadius:8,boxSizing:"border-box"}} />
                    </div>
                  ))}
                </div>
                <div style={{display:"flex",gap:8}}>
                  <button onClick={()=>setEditId(null)}
                    style={{flex:1,padding:"9px",background:"#fff",border:"1px solid #D3D1C7",borderRadius:8,fontSize:13,cursor:"pointer"}}>Cancel</button>
                  <button onClick={()=>saveAvail(doc.id)}
                    style={{flex:1,padding:"9px",background:T.mid,color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:600,cursor:"pointer"}}>Save</button>
                </div>
              </div>
            ):(
              <button onClick={()=>{
                setAvailForm({start:doc.start,end:doc.end,tokens:doc.totalTokens,avgMin:doc.avgMin,
                  consultationFee:doc.consultationFee,freeRevisitDays:doc.freeRevisitDays});
                setEditId(doc.id); setPayEditId(null);
              }}
                style={{width:"100%",padding:"10px",background:"transparent",
                  border:"1px solid #D3D1C7",borderRadius:8,fontSize:13,cursor:"pointer",color:"#666",marginBottom:6}}>
                ✏️ Edit Schedule & Fees
              </button>
            )}

            {/* edit payment details */}
            {payEditId===doc.id?(
              <div style={{background:"#F8F8F5",borderRadius:12,padding:14}}>
                <div style={{fontWeight:600,fontSize:13,color:T.dark,marginBottom:12}}>Edit Payment Details</div>
                <div style={{display:"flex",flexDirection:"column",gap:10}}>
                  {[["upiId","UPI ID","text","yourname@upi"],
                    ["accountHolder","Account Holder","text","Name on account"],
                    ["bankName","Bank Name","text","e.g. SBI"],
                    ["ifscCode","IFSC Code","text","SBIN0001234"],
                    ["accountNumber","Account Number","password","Account number"]].map(([k,label,type,ph])=>(
                    <div key={k}>
                      <label style={{fontSize:12,color:"#666",display:"block",marginBottom:4}}>{label}</label>
                      <input type={type} value={payForm[k]||""} placeholder={ph}
                        onChange={e=>setPayForm(p=>({...p,[k]:e.target.value}))}
                        style={{width:"100%",padding:"9px",fontSize:14,border:"1px solid #D3D1C7",
                          borderRadius:8,boxSizing:"border-box"}} />
                    </div>
                  ))}
                  {payForm.upiId&&(
                    <div style={{textAlign:"center",padding:"12px",background:"#fff",borderRadius:10}}>
                      <img src={upiQr(payForm.upiId, doc.name, doc.consultationFee||0)}
                        alt="QR" style={{width:100,height:100,borderRadius:8,border:`1.5px solid ${T.pale}`,padding:4}} />
                    </div>
                  )}
                </div>
                <div style={{display:"flex",gap:8,marginTop:12}}>
                  <button onClick={()=>setPayEditId(null)}
                    style={{flex:1,padding:"9px",background:"#fff",border:"1px solid #D3D1C7",borderRadius:8,fontSize:13,cursor:"pointer"}}>Cancel</button>
                  <button onClick={()=>savePayment(doc.id)}
                    style={{flex:1,padding:"9px",background:T.mid,color:"#fff",border:"none",borderRadius:8,fontSize:13,fontWeight:600,cursor:"pointer"}}>Save</button>
                </div>
              </div>
            ):(
              <button onClick={()=>{
                setPayForm({upiId:doc.upiId,accountHolder:doc.accountHolder,bankName:doc.bankName,
                  accountNumber:doc.accountNumber,ifscCode:doc.ifscCode});
                setPayEditId(doc.id); setEditId(null);
              }}
                style={{width:"100%",padding:"10px",background:"transparent",
                  border:"1px solid #D3D1C7",borderRadius:8,fontSize:13,cursor:"pointer",color:"#666"}}>
                💳 Edit Payment Details
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Shared styles ────────────────────────────────────────────────────────────
const primaryBtn = {
  width:"100%", padding:"14px", background:T.mid, color:"#fff",
  border:"none", borderRadius:12, fontSize:16, fontWeight:700, cursor:"pointer",
};
const modalWrap = {
  position:"fixed", inset:0, background:"rgba(0,0,0,.5)",
  display:"flex", alignItems:"center", justifyContent:"center",
  zIndex:10000, padding:"16px",
};
const modalBox = {
  background:"#fff", borderRadius:20, padding:"20px",
  width:"100%", maxWidth:440, boxShadow:"0 24px 80px rgba(0,0,0,.2)",
};

// ─── ROOT ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [userRole, setUserRole]   = useState(null);
  const [appConfig, setAppConfig] = useState({...DEFAULT_CONFIG});
  const [doctors,  setDoctors]    = useState(DEMO_DOCTORS);
  const [bookings, setBookings]   = useState([]);
  const [registeredPatients, setRegisteredPatients] = useState([]);
  const [toast, setToast]         = useState({ msg:"", isErr:false });

  // patient state (lifted)
  const [currentPatient,  setCurrentPatient]  = useState(null);
  const [patientScreen,   setPatientScreen]   = useState("home");
  const [rateId,          setRateId]          = useState(null);
  const [tempStar,        setTempStar]        = useState(0);

  const notify = (msg, type="ok") => {
    setToast({ msg, isErr:type==="err" });
    setTimeout(()=>setToast({msg:"",isErr:false}), 2800);
  };

  if (!userRole) return (
    <Landing setUserRole={setUserRole}
      appConfig={appConfig} setAppConfig={setAppConfig}
      doctors={doctors} bookings={bookings} />
  );

  return (
    <div style={{fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
      maxWidth:480,margin:"0 auto",minHeight:"100vh",background:"#FAFAF9"}}>
      <Toast msg={toast.msg} isErr={toast.isErr} />

      <div style={{background:`linear-gradient(135deg,${T.dark} 0%,${T.mid} 100%)`,
        color:"#fff",padding:"16px 20px",display:"flex",alignItems:"center",gap:12,
        boxShadow:"0 4px 20px rgba(8,80,65,.25)"}}>
        <div style={{width:36,height:36,borderRadius:10,background:"rgba(255,255,255,.2)",
          display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,flexShrink:0}}>⊕</div>
        <div style={{flex:1}}>
          <div style={{fontWeight:800,fontSize:18,letterSpacing:-.3}}>MedQueue</div>
          <div style={{fontSize:11,opacity:.55,marginTop:1}}>
            {userRole==="patient"?"👤 Patient Portal":"🩺 Doctor / Staff Portal"}
          </div>
        </div>
        <button onClick={()=>setUserRole(null)}
          style={{background:"rgba(255,255,255,.15)",border:"none",borderRadius:8,
            padding:"7px 13px",color:"#fff",fontSize:12,cursor:"pointer",fontWeight:500}}>
          ← Switch Role
        </button>
      </div>

      <div style={{padding:"20px"}}>
        {userRole==="patient"
          ? <PatientView
              doctors={doctors} bookings={bookings} setBookings={setBookings}
              appConfig={appConfig} notify={notify}
              currentPatient={currentPatient} setCurrentPatient={setCurrentPatient}
              registeredPatients={registeredPatients} setRegisteredPatients={setRegisteredPatients}
              patientScreen={patientScreen} setPatientScreen={setPatientScreen}
              rateId={rateId} setRateId={setRateId}
              tempStar={tempStar} setTempStar={setTempStar}
            />
          : <DoctorView
              doctors={doctors} setDoctors={setDoctors}
              bookings={bookings} setBookings={setBookings}
              registeredPatients={registeredPatients} setRegisteredPatients={setRegisteredPatients}
              appConfig={appConfig} notify={notify}
            />
        }
      </div>
    </div>
  );
}
